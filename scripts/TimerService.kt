package setlist.overlay

import android.app.*
import android.content.*
import android.content.res.Configuration
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.*
import android.provider.Settings
import android.view.*
import android.widget.*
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
        val active = schedule?.getLong("until") ?: 0L
        if (dismissed || !context.allowed() || active <= System.currentTimeMillis()) {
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
            Timer.schedule = if (json.isEmpty()) null else JSONObject(json)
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
    private val panel = GradientDrawable()
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
    private val params by lazy {
        WindowManager.LayoutParams(dp(178), dp(64),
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
        try {
            val channel = "floating-workout"
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(channel, "Floating timer", NotificationManager.IMPORTANCE_LOW)
                    .apply { setSound(null, null); enableVibration(false) })
            startForeground(7816, Notification.Builder(this, channel)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("Setlist floating timer")
                .setContentText("Tap to return to your workout")
                .setContentIntent(PendingIntent.getActivity(this, 0, launch(), PendingIntent.FLAG_IMMUTABLE))
                .setOnlyAlertOnce(true).setOngoing(true).build())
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

    fun refresh() {
        handler.removeCallbacks(tick)
        val data = Timer.schedule
        val now = System.currentTimeMillis()
        if (data == null || !allowed() || Timer.dismissed) return finishTimer()
        val until = data.getLong("until")
        if (now >= until + 5000) return finishTimer()
        if (Timer.visible) {
            hide()
            handler.postDelayed(tick, until + 5000 - now)
            return
        }
        var end = until
        var cue = data.getString("done")
        var start = until
        val rows = data.getJSONArray("rows")
        for (i in 0 until rows.length()) {
            val row = rows.getJSONObject(i)
            if (row.getLong("end") > now) {
                end = row.getLong("end")
                cue = row.getString("label")
                start = if (i == 0) 0 else rows.getJSONObject(i - 1).getLong("end")
                break
            }
        }
        val seconds = (end - now + 999).coerceAtLeast(0) / 1000
        val time = "%d:%02d".format(seconds / 60, seconds % 60)
        try {
            if (bubble == null) attach()
            panel.setColor(if (now - start < 3000) OneUI.primary else OneUI.live)
            label.text = if (now >= until) cue else data.optString("prefix") + time + "\n" + cue
        } catch (_: RuntimeException) {
            return finishTimer()
        }
        val delay = when {
            now < until -> (end - now - 1) % 1000 + 1
            now < until + 3000 -> until + 3000 - now
            else -> until + 5000 - now
        }
        handler.postDelayed(tick, delay)
    }

    private fun clampPosition() {
        val screen = resources.displayMetrics
        params.x = params.x.coerceIn(0, (screen.widthPixels - params.width).coerceAtLeast(0))
        params.y = params.y.coerceIn(0, (screen.heightPixels - params.height).coerceAtLeast(0))
    }

    private fun attach() {
        val root = LinearLayout(this)
        panel.cornerRadius = dp(OneUI.radius).toFloat()
        root.background = panel
        label = TextView(this).apply {
            gravity = Gravity.CENTER
            setTextColor(OneUI.surface)
            textSize = OneUI.label.toFloat()
            maxLines = 3
            ellipsize = android.text.TextUtils.TruncateAt.END
            setAutoSizeTextTypeUniformWithConfiguration(10, 15, 1, android.util.TypedValue.COMPLEX_UNIT_SP)
            setOnClickListener { startActivity(launch()) }
        }
        root.addView(label, LinearLayout.LayoutParams(0, -1, 1f))
        root.addView(TextView(this).apply {
            text = "×"
            contentDescription = "Hide timer until you return to Setlist"
            textSize = OneUI.heading.toFloat()
            gravity = Gravity.CENTER
            setTextColor(OneUI.surface)
            setOnClickListener { Timer.dismissed = true; finishTimer() }
        }, dp(OneUI.target), -1)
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
