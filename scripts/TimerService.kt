package setlist.overlay

import android.app.*
import android.content.*
import android.content.res.Configuration
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.*
import android.provider.Settings
import android.view.*
import android.widget.*
import androidx.core.app.NotificationCompat
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import org.json.JSONObject
import kotlin.math.abs

class TimerPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext) =
        if (Build.VERSION.SDK_INT >= 26) listOf(TimerModule(reactContext)) else emptyList()
    override fun createViewManagers(reactContext: ReactApplicationContext) = emptyList<ViewManager<*, *>>()
}

private fun Context.allowed() = Build.VERSION.SDK_INT >= 26 && Settings.canDrawOverlays(this)

// All state changes and window operations run on the main looper. A queued
// service start always reads the latest schedule, even after cancellation.
private object Timer {
    var visible = false
    var schedule: JSONObject? = null
    var service: TimerService? = null
    var dismissed = false

    fun reconcile(context: Context) {
        if (dismissed || !context.allowed() || schedule == null) {
            service?.finishTimer()
        } else if (service != null) {
            service?.refresh()
        } else if (visible) {
            runCatching { context.startForegroundService(Intent(context, TimerService::class.java)) }
        }
    }
}

class TimerModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context), LifecycleEventListener {
    init { context.addLifecycleEventListener(this) }
    override fun getName() = "FloatingTimer"
    override fun onHostResume() {
        Timer.visible = true
        Timer.dismissed = false
        Timer.reconcile(context)
    }
    override fun onHostPause() {
        Timer.visible = false
        Timer.service?.refresh()
    }
    override fun onHostDestroy() {
        Timer.visible = false
        Timer.service?.finishTimer()
    }

    @ReactMethod fun sync(json: String) {
        context.runOnUiQueueThread {
            val next = if (json.isEmpty()) null else JSONObject(json)
            // An untimed step has no persisted start. Keep its anchor across re-renders.
            if (next != null && !next.has("until") && !next.has("paused") && !next.has("since")) {
                val previous = Timer.schedule?.takeIf { it.optString("kind") == next.getString("kind") }
                next.put("since", previous?.optLong("since") ?: System.currentTimeMillis())
            }
            Timer.schedule = next
            Timer.reconcile(context)
        }
    }
    @ReactMethod fun allowed(promise: Promise) = promise.resolve(context.allowed())
    @ReactMethod fun request(promise: Promise) {
        context.runOnUiQueueThread {
            val result = runCatching {
                val activity = requireNotNull(context.currentActivity)
                activity.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + context.packageName)))
            }
            promise.resolve(result.isSuccess)
        }
    }
}

class TimerService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private val tick = Runnable { refresh() }
    private val windows by lazy { getSystemService(WindowManager::class.java) }
    private var bubble: View? = null
    private lateinit var label: TextView
    private lateinit var ring: HideRing
    private var posted: Clock? = null
    private val channel = "floating-workout"
    private val notificationId = 7816
    private val dismissAction = "setlist.overlay.DISMISS_NOTIFICATION"
    private var notificationDismissed = false
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
    private val params by lazy {
        WindowManager.LayoutParams(dp(172), dp(54),
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT).apply {
            gravity = Gravity.TOP or Gravity.LEFT
            x = dp(12)
            y = dp(80)
        }
    }
    private fun launch() = requireNotNull(packageManager.getLaunchIntentForPackage(packageName))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)

    override fun onBind(intent: Intent?) = null
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == dismissAction) {
            // Swiping away a Live Update must not bring it back at the next interval.
            notificationDismissed = true
            if (Timer.service !== this) stopSelf(startId)
            return START_NOT_STICKY
        }
        try {
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(channel, "Floating timer", NotificationManager.IMPORTANCE_LOW)
                    .apply { setSound(null, null); enableVibration(false) })
            notificationDismissed = false
            posted = null
            Timer.service = this
            refresh()
        } catch (_: RuntimeException) {
            finishTimer()
        }
        return START_NOT_STICKY
    }

    private fun hide() {
        bubble?.let { runCatching { windows.removeViewImmediate(it) } }
        bubble = null
    }
    fun finishTimer() {
        handler.removeCallbacks(tick)
        hide()
        if (Timer.service === this) Timer.service = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }
    override fun onDestroy() {
        handler.removeCallbacks(tick)
        hide()
        if (Timer.service === this) Timer.service = null
        super.onDestroy()
    }
    override fun onConfigurationChanged(config: Configuration) {
        super.onConfigurationChanged(config)
        hide()
        refresh()
    }

    // Android ticks the notification itself. Only replace it when the phase changes.
    private data class Clock(val title: String, val anchor: Long, val start: Long? = null,
                             val paused: Long? = null, val overtime: Boolean = false)

    private fun clock(data: JSONObject, now: Long): Clock {
        val kind = data.getString("kind")
        if (data.has("paused")) return Clock(kind, 0, paused = data.getLong("paused"))
        val rows = data.optJSONArray("rows") ?: return Clock(kind, data.getLong("since"))
        for (i in 0 until rows.length()) {
            val row = rows.getJSONObject(i)
            val end = row.getLong("end")
            if (end > now) return Clock(kind, end, row.getLong("start"))
        }
        return Clock("$kind over", data.getLong("until"), overtime = true)
    }

    private fun post(clock: Clock, time: String) {
        if (notificationDismissed || posted == clock) return
        val builder = NotificationCompat.Builder(this, channel)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(if (clock.paused != null) "Paused $time" else clock.title)
            .setContentText("Tap to return to your workout")
            .setContentIntent(PendingIntent.getActivity(this, 0, launch(), PendingIntent.FLAG_IMMUTABLE))
            .setDeleteIntent(PendingIntent.getService(this, 0,
                Intent(this, TimerService::class.java).setAction(dismissAction), PendingIntent.FLAG_IMMUTABLE))
            .setOnlyAlertOnce(true).setOngoing(true)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setShowWhen(clock.paused == null)
        if (clock.paused == null) {
            builder.setWhen(clock.anchor).setUsesChronometer(true)
                .setChronometerCountDown(clock.start != null)
                .setRequestPromotedOngoing(Build.VERSION.SDK_INT >= 36)
        }
        if (posted == null) startForeground(notificationId, builder.build())
        else getSystemService(NotificationManager::class.java).notify(notificationId, builder.build())
        posted = clock
    }

    fun refresh() {
        handler.removeCallbacks(tick)
        val data = Timer.schedule
        val now = System.currentTimeMillis()
        if (data == null || !allowed() || Timer.dismissed) return finishTimer()
        val clock = clock(data, now)
        val remaining = clock.anchor - now
        val seconds = clock.paused ?: if (clock.start != null) (remaining + 999) / 1000
            else (-remaining).coerceAtLeast(0) / 1000
        val time = (if (clock.overtime) "+" else "") +
            "%02d:%02d".format(java.util.Locale.US, seconds / 60, seconds % 60)
        try {
            post(clock, time)
            if (Timer.visible) {
                hide()
                if (clock.start != null) handler.postDelayed(tick, remaining)
                return
            }
            if (bubble == null) attach()
            label.text = if (clock.paused != null) "\u2161  $time" else time
            label.contentDescription = "${clock.title}, $time. Return to Setlist"
            label.setTextColor(if (clock.overtime) OneUI.accent else OneUI.surface)
            ring.progress = if (clock.start == null) 1f else
                (remaining.toFloat() / (clock.anchor - clock.start).coerceAtLeast(1)).coerceIn(0f, 1f)
        } catch (_: RuntimeException) {
            return finishTimer()
        }
        if (clock.paused == null) handler.postDelayed(tick, Math.floorMod(remaining - 1, 1000L) + 1)
    }

    private inner class HideRing : View(this@TimerService) {
        private val pen = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeCap = Paint.Cap.ROUND
            strokeWidth = dp(3).toFloat()
        }
        var progress = 1f
            set(value) { field = value; invalidate() }

        override fun onDraw(canvas: Canvas) {
            val x = width / 2f
            val y = height / 2f
            val r = dp(17).toFloat()
            pen.color = OneUI.track
            canvas.drawCircle(x, y, r, pen)
            pen.color = OneUI.accent
            canvas.drawArc(x-r, y-r, x+r, y+r, -90f, 360f * progress, false, pen)
            pen.color = OneUI.surface
            val d = dp(4)
            canvas.drawLine(x-d, y-d, x+d, y+d, pen)
            canvas.drawLine(x+d, y-d, x-d, y+d, pen)
        }
    }

    private fun clampPosition() {
        val screen = resources.displayMetrics
        params.x = params.x.coerceIn(0, (screen.widthPixels - params.width).coerceAtLeast(0))
        params.y = params.y.coerceIn(0, (screen.heightPixels - params.height).coerceAtLeast(0))
    }

    private fun attach() {
        val root = LinearLayout(this)
        root.background = GradientDrawable().apply {
            cornerRadius = params.height / 2f
            setColor(OneUI.live)
        }
        root.setPadding(dp(6), 0, dp(3), 0)
        label = TextView(this).apply {
            gravity = Gravity.CENTER
            setTextColor(OneUI.surface)
            textDirection = View.TEXT_DIRECTION_LTR
            fontFeatureSettings = "tnum"
            maxLines = 1
            setAutoSizeTextTypeUniformWithConfiguration(12, 26, 1, android.util.TypedValue.COMPLEX_UNIT_DIP)
            setOnClickListener { startActivity(launch()) }
        }
        root.addView(label, LinearLayout.LayoutParams(0, -1, 1f))
        ring = HideRing().apply {
            contentDescription = "Hide timer until you return to Setlist"
            setOnClickListener { Timer.dismissed = true; finishTimer() }
        }
        root.addView(ring, dp(OneUI.target), -1)
        val slop = ViewConfiguration.get(this).scaledTouchSlop
        var x = 0f
        var y = 0f
        var left = 0
        var top = 0
        var dragging = false
        label.setOnTouchListener { view, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    x = event.rawX
                    y = event.rawY
                    left = params.x
                    top = params.y
                    dragging = false
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = event.rawX - x
                    val dy = event.rawY - y
                    if (abs(dx) > slop || abs(dy) > slop) dragging = true
                    if (dragging) {
                        params.x = left + dx.toInt()
                        params.y = top + dy.toInt()
                        clampPosition()
                        runCatching { windows.updateViewLayout(root, params) }.onFailure { finishTimer() }
                    }
                }
                MotionEvent.ACTION_UP -> if (!dragging) view.performClick()
            }
            true
        }
        clampPosition()
        windows.addView(root, params)
        bubble = root
    }
}
