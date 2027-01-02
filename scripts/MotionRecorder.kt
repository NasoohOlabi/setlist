package setlist.motion

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedWriter
import java.io.File
import java.io.FileWriter
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import kotlin.math.round

class MotionPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext) =
        listOf(MotionModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext) =
        emptyList<ViewManager<*, *>>()
}

class MotionModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context), LifecycleEventListener, SensorEventListener {

    private val lock = Any()
    private val maxTotalBytes = 25L * 1024L * 1024L
    private val samplePeriodUs = 50_000 // 20 Hz
    private val minWriteIntervalMs = 45L
    private val flushIntervalMs = 2_000L

    private var thread: HandlerThread? = null
    private var handler: Handler? = null
    private var writer: BufferedWriter? = null
    private var sessionId: String? = null
    private var activeSensors: List<String> = emptyList()
    private var sampleCount = 0
    private var eventCount = 0
    private var lastSampleMs = 0L
    private var lastFlushMs = 0L
    private var screenReceiver: BroadcastReceiver? = null

    private var hasAccel = false
    private var hasGyro = false
    private var hasLinear = false
    private val accel = FloatArray(3)
    private val gyro = FloatArray(3)
    private val linear = FloatArray(3)

    init {
        context.addLifecycleEventListener(this)
    }

    override fun getName() = "MotionRecorder"

    private fun logsDir(): File {
        val dir = File(context.filesDir, "motion-logs")
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    private fun r3(v: Float): Double = round(v.toDouble() * 1000.0) / 1000.0

    private fun pruneOldFiles() {
        val files = logsDir().listFiles { f -> f.isFile && f.name.endsWith(".jsonl") }
            ?.sortedBy { it.lastModified() } ?: return
        var total = files.sumOf { it.length() }
        for (file in files) {
            if (total <= maxTotalBytes) break
            if (sessionId != null && file.name.contains(sessionId!!)) continue
            total -= file.length()
            file.delete()
        }
    }

    private fun writeLineLocked(line: String, flushNow: Boolean = false) {
        val out = writer ?: return
        runCatching {
            out.write(line)
            out.newLine()
            val now = System.currentTimeMillis()
            if (flushNow || now - lastFlushMs >= flushIntervalMs) {
                out.flush()
                lastFlushMs = now
            }
        }
    }

    private fun writeEventLocked(ev: String, extra: JSONObject? = null) {
        if (writer == null) return
        val obj = extra ?: JSONObject()
        obj.put("t", System.currentTimeMillis())
        obj.put("k", "e")
        if (!obj.has("ev")) obj.put("ev", ev)
        eventCount++
        writeLineLocked(obj.toString(), flushNow = true)
    }

    private fun stopLocked() {
        val sm = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        sm?.unregisterListener(this)
        screenReceiver?.let {
            runCatching { context.unregisterReceiver(it) }
            screenReceiver = null
        }
        if (writer != null) {
            writeEventLocked("session_stop")
            runCatching {
                writer?.flush()
                writer?.close()
            }
            writer = null
        }
        thread?.quitSafely()
        thread = null
        handler = null
        sessionId = null
        activeSensors = emptyList()
        hasAccel = false
        hasGyro = false
        hasLinear = false
    }

    override fun onHostResume() {
        synchronized(lock) {
            if (writer != null) writeEventLocked("app_foreground")
        }
    }

    override fun onHostPause() {
        synchronized(lock) {
            if (writer != null) writeEventLocked("app_background")
        }
    }

    override fun onHostDestroy() {
        synchronized(lock) { stopLocked() }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    override fun onSensorChanged(event: SensorEvent) {
        synchronized(lock) {
            if (writer == null) return
            when (event.sensor.type) {
                Sensor.TYPE_ACCELEROMETER -> {
                    accel[0] = event.values[0]
                    accel[1] = event.values[1]
                    accel[2] = event.values[2]
                    hasAccel = true
                }
                Sensor.TYPE_GYROSCOPE -> {
                    gyro[0] = event.values[0]
                    gyro[1] = event.values[1]
                    gyro[2] = event.values[2]
                    hasGyro = true
                }
                Sensor.TYPE_LINEAR_ACCELERATION -> {
                    linear[0] = event.values[0]
                    linear[1] = event.values[1]
                    linear[2] = event.values[2]
                    hasLinear = true
                }
                else -> return
            }
            val now = System.currentTimeMillis()
            if (now - lastSampleMs < minWriteIntervalMs) return
            lastSampleMs = now
            val row = JSONObject()
            row.put("t", now)
            row.put("k", "s")
            if (hasAccel) row.put("a", JSONArray().put(r3(accel[0])).put(r3(accel[1])).put(r3(accel[2])))
            if (hasGyro) row.put("g", JSONArray().put(r3(gyro[0])).put(r3(gyro[1])).put(r3(gyro[2])))
            if (hasLinear) row.put("l", JSONArray().put(r3(linear[0])).put(r3(linear[1])).put(r3(linear[2])))
            sampleCount++
            writeLineLocked(row.toString(), flushNow = false)
        }
    }

    @ReactMethod
    fun start(metaJson: String, promise: Promise) {
        synchronized(lock) {
            val meta = runCatching { JSONObject(metaJson) }.getOrElse { JSONObject() }
            val requestedId = meta.optString("id").takeIf { it.isNotBlank() }
            if (writer != null && requestedId != null && requestedId == sessionId) {
                val res = Arguments.createMap()
                res.putString("id", sessionId)
                val arr = Arguments.createArray()
                activeSensors.forEach { arr.pushString(it) }
                res.putArray("sensors", arr)
                promise.resolve(res)
                return
            }
            stopLocked()
            pruneOldFiles()

            val id = requestedId ?: UUID.randomUUID().toString().substring(0, 8)
            val now = System.currentTimeMillis()
            val file = File(logsDir(), "motion-$now-$id.jsonl")
            val sm = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
            val worker = HandlerThread("SetlistMotion").apply { start() }
            val h = Handler(worker.looper)

            val registered = mutableListOf<String>()
            if (sm != null) {
                listOf(
                    Sensor.TYPE_ACCELEROMETER to "accelerometer",
                    Sensor.TYPE_GYROSCOPE to "gyroscope",
                    Sensor.TYPE_LINEAR_ACCELERATION to "linear_acceleration",
                ).forEach { (type, label) ->
                    sm.getDefaultSensor(type)?.let { sensor ->
                        if (sm.registerListener(this, sensor, samplePeriodUs, 200_000, h)) {
                            registered.add(label)
                        }
                    }
                }
            }

            writer = BufferedWriter(FileWriter(file, true), 16 * 1024)
            thread = worker
            handler = h
            sessionId = id
            activeSensors = registered
            sampleCount = 0
            eventCount = 0
            lastSampleMs = 0L
            lastFlushMs = now

            val header = JSONObject().apply {
                put("t", now)
                put("k", "meta")
                put("version", 1)
                put("id", id)
                put("hz", 20)
                put("device", Build.MODEL)
                put("sdk", Build.VERSION.SDK_INT)
                put("sensors", JSONArray(registered))
                val keys = meta.keys()
                while (keys.hasNext()) {
                    val key = keys.next()
                    if (!has(key)) put(key, meta.get(key))
                }
            }
            writeLineLocked(header.toString(), flushNow = true)

            val receiver = object : BroadcastReceiver() {
                override fun onReceive(ctx: Context?, intent: Intent?) {
                    synchronized(lock) {
                        when (intent?.action) {
                            Intent.ACTION_SCREEN_OFF -> writeEventLocked("screen_off")
                            Intent.ACTION_SCREEN_ON -> writeEventLocked("screen_on")
                        }
                    }
                }
            }
            val filter = IntentFilter().apply {
                addAction(Intent.ACTION_SCREEN_OFF)
                addAction(Intent.ACTION_SCREEN_ON)
            }
            runCatching {
                if (Build.VERSION.SDK_INT >= 33) {
                    context.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
                } else {
                    @Suppress("DEPRECATION")
                    context.registerReceiver(receiver, filter)
                }
                screenReceiver = receiver
            }

            val res = Arguments.createMap()
            res.putString("id", id)
            val arr = Arguments.createArray()
            registered.forEach { arr.pushString(it) }
            res.putArray("sensors", arr)
            promise.resolve(res)
        }
    }

    @ReactMethod
    fun mark(eventJson: String) {
        synchronized(lock) {
            if (writer == null) return
            val obj = runCatching { JSONObject(eventJson) }.getOrElse { JSONObject() }
            writeEventLocked(obj.optString("ev", "mark"), obj)
        }
    }

    @ReactMethod
    fun stop(promise: Promise) {
        synchronized(lock) {
            stopLocked()
            promise.resolve(null)
        }
    }

    @ReactMethod
    fun status(promise: Promise) {
        synchronized(lock) {
            val files = logsDir().listFiles { f -> f.isFile && f.name.endsWith(".jsonl") } ?: emptyArray()
            val map = Arguments.createMap()
            map.putBoolean("recording", writer != null)
            map.putString("sessionId", sessionId)
            map.putInt("samples", sampleCount)
            map.putInt("events", eventCount)
            map.putInt("sessions", files.size)
            map.putDouble("totalBytes", files.sumOf { it.length() }.toDouble())
            val arr = Arguments.createArray()
            activeSensors.forEach { arr.pushString(it) }
            map.putArray("sensors", arr)
            promise.resolve(map)
        }
    }

    @ReactMethod
    fun exportAll(promise: Promise) {
        synchronized(lock) {
            runCatching { writer?.flush() }
            val files = logsDir().listFiles { f -> f.isFile && f.name.endsWith(".jsonl") }
                ?.sortedBy { it.name } ?: emptyList()
            if (files.isEmpty()) {
                promise.resolve(null)
                return
            }
            val stamp = SimpleDateFormat("yyyy-MM-dd-HHmm", Locale.US).format(Date())
            val out = File(context.cacheDir, "Setlist-motion-$stamp.jsonl")
            runCatching {
                BufferedWriter(FileWriter(out, false), 32 * 1024).use { bw ->
                    for (file in files) {
                        file.forEachLine { line ->
                            if (line.isNotBlank()) {
                                bw.write(line)
                                bw.newLine()
                            }
                        }
                    }
                }
                promise.resolve(Uri.fromFile(out).toString())
            }.onFailure { err ->
                promise.reject("EXPORT_FAILED", err.message, err)
            }
        }
    }

    @ReactMethod
    fun clear(promise: Promise) {
        synchronized(lock) {
            stopLocked()
            val files = logsDir().listFiles { f -> f.isFile && f.name.endsWith(".jsonl") } ?: emptyArray()
            files.forEach { it.delete() }
            promise.resolve(null)
        }
    }
}
