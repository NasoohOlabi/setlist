package setlist.chat

import android.content.*
import android.net.Uri
import android.os.*
import androidx.appcompat.app.AlertDialog
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.common.LifecycleState
import com.facebook.react.uimanager.ViewManager
import java.io.FileNotFoundException
import java.text.SimpleDateFormat
import java.util.*
import kotlin.concurrent.thread

class CoachPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext) = listOf(CoachExport(context))
    override fun createViewManagers(context: ReactApplicationContext) = emptyList<ViewManager<*, *>>()
}

class CoachExport(private val react: ReactApplicationContext) : ReactContextBaseJavaModule(react) {
    override fun getName() = "CoachExport"
    @ReactMethod fun enable() { Requests.context = react }
    override fun invalidate() {
        if (Requests.context === react) Requests.context = null
        super.invalidate()
    }
    @ReactMethod fun respond(id: String, data: String) {
        Requests.main.post { Requests.finish(id, data) }
    }
}

// One request per pipe. Only the foreground app can approve it, and a late
// JS response cannot be routed to a subsequent caller.
private object Requests {
    @Volatile var context: ReactApplicationContext? = null
    val main = Handler(Looper.getMainLooper())
    private var active: String? = null
    private var deadline = 0L
    private var output: ParcelFileDescriptor? = null
    private var dialog: AlertDialog? = null

    fun ask(day: String, pipe: ParcelFileDescriptor) {
        val react = context
        val activity = react?.currentActivity
        if (active != null || activity == null || react.lifecycleState != LifecycleState.RESUMED ||
            !activity.hasWindowFocus()) return pipe.close()
        val id = UUID.randomUUID().toString()
        active = id
        deadline = SystemClock.elapsedRealtime() + 60000
        output = pipe
        main.postDelayed({ finish(id, "") }, 60000)
        dialog = AlertDialog.Builder(activity)
            .setTitle("Share Coach chat for $day?")
            .setMessage("An ADB computer requested this day's private messages, plan details and delivery events. Allow once only if you started this request. Expires in 60 seconds.")
            .setNegativeButton("Cancel") { _, _ -> finish(id, "") }
            .setOnCancelListener { finish(id, "") }
            .setPositiveButton("Allow once") { _, _ ->
                if (active == id && react.lifecycleState == LifecycleState.RESUMED) {
                    react.emitDeviceEvent("coachExport", Arguments.createMap().apply {
                        putString("id", id)
                        putString("day", day)
                    })
                } else finish(id, "")
            }.show()
    }

    fun finish(id: String, data: String) {
        if (active != id) return
        val pipe = output ?: return
        active = null
        output = null
        if (dialog?.isShowing == true) dialog?.dismiss()
        dialog = null
        val approved = SystemClock.elapsedRealtime() < deadline
        thread {
            runCatching {
                ParcelFileDescriptor.AutoCloseOutputStream(pipe).use {
                    if (approved) it.write(data.toByteArray())
                }
            }
        }
    }
}

class CoachProvider : ContentProvider() {
    override fun onCreate() = true
    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        if (Binder.getCallingUid() != 2000 || mode != "r") throw SecurityException("ADB shell only")
        val date = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { isLenient = false }
        val day = when (val input = uri.pathSegments.singleOrNull()) {
            "today" -> date.format(Date())
            else -> input?.takeIf {
                it.matches(Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}")) &&
                    runCatching { date.format(date.parse(it)!!) == it }.getOrDefault(false)
            } ?: throw FileNotFoundException("Expected today or YYYY-MM-DD")
        }
        val (read, write) = ParcelFileDescriptor.createPipe()
        Requests.main.post { Requests.ask(day, write) }
        return read
    }
    override fun getType(uri: Uri) = null
    override fun query(uri: Uri, p: Array<String>?, s: String?, a: Array<String>?, o: String?) = null
    override fun insert(uri: Uri, values: ContentValues?) = null
    override fun update(uri: Uri, values: ContentValues?, s: String?, a: Array<String>?) = 0
    override fun delete(uri: Uri, s: String?, a: Array<String>?) = 0
}
