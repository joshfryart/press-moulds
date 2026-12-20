package art.joshfry.brotherprint

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Handler
import android.os.Looper
import java.net.Inet4Address

/** Looks for printers on the Wi-Fi (raw-port and IPP adverts) for a few seconds. */
class Finder(ctx: Context) {
    private val nsd = ctx.getSystemService(Context.NSD_SERVICE) as NsdManager
    private val main = Handler(Looper.getMainLooper())
    private val found = linkedMapOf<String, String>()   // ip -> name
    private val toResolve = ArrayDeque<NsdServiceInfo>()
    private var resolving = false
    private val listeners = mutableListOf<NsdManager.DiscoveryListener>()

    fun find(seconds: Long, done: (Map<String, String>) -> Unit) {
        for (type in listOf("_pdl-datastream._tcp.", "_ipp._tcp.", "_printer._tcp.")) {
            val l = object : NsdManager.DiscoveryListener {
                override fun onDiscoveryStarted(t: String) {}
                override fun onDiscoveryStopped(t: String) {}
                override fun onStartDiscoveryFailed(t: String, e: Int) {}
                override fun onStopDiscoveryFailed(t: String, e: Int) {}
                override fun onServiceLost(s: NsdServiceInfo) {}
                override fun onServiceFound(s: NsdServiceInfo) { main.post { toResolve.add(s); next() } }
            }
            runCatching { nsd.discoverServices(type, NsdManager.PROTOCOL_DNS_SD, l); listeners.add(l) }
        }
        main.postDelayed({
            listeners.forEach { runCatching { nsd.stopServiceDiscovery(it) } }
            listeners.clear()
            done(LinkedHashMap(found))
        }, seconds * 1000)
    }

    @Suppress("DEPRECATION")
    private fun next() {
        if (resolving) return
        val s = toResolve.removeFirstOrNull() ?: return
        resolving = true
        runCatching {
            nsd.resolveService(s, object : NsdManager.ResolveListener {
                override fun onResolveFailed(si: NsdServiceInfo, e: Int) { main.post { resolving = false; next() } }
                override fun onServiceResolved(si: NsdServiceInfo) {
                    main.post {
                        val h = si.host
                        if (h is Inet4Address) found.putIfAbsent(h.hostAddress ?: "", si.serviceName)
                        resolving = false; next()
                    }
                }
            })
        }.onFailure { resolving = false }
    }
}
