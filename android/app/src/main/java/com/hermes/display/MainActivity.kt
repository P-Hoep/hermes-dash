package com.hermes.display

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private lateinit var prefs: DisplayPrefs
    private lateinit var webView: WebView
    private lateinit var overlayBox: LinearLayout
    private lateinit var overlayTitle: TextView
    private lateinit var overlaySubtitle: TextView
    private lateinit var hudBar: LinearLayout

    private val handler = Handler(Looper.getMainLooper())
    private val ioExecutor = Executors.newSingleThreadExecutor()
    private var retryDelayMs = 2000L
    private var isConnecting = false
    private var lastBackPressMs = 0L
    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    private val retryRunnable = Runnable { connectAndLoad() }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = DisplayPrefs(this)

        // Keep TV screen awake and immersive fullscreen
        window.addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
                WindowManager.LayoutParams.FLAG_FULLSCREEN
        )
        applyImmersiveMode()

        buildLayout()
        configureWebView()
        registerNetworkMonitor()

        if (!prefs.isConfigured()) {
            openSettings(firstRun = true)
        } else {
            connectAndLoad()
        }
    }

    override fun onResume() {
        super.onResume()
        applyImmersiveMode()
        if (prefs.isConfigured() && webView.url.isNullOrBlank()) {
            connectAndLoad()
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) applyImmersiveMode()
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        unregisterNetworkMonitor()
        webView.destroy()
        ioExecutor.shutdownNow()
        super.onDestroy()
    }

    @Suppress("DEPRECATION")
    private fun applyImmersiveMode() {
        window.decorView.systemUiVisibility = (
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            )
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun buildLayout() {
        val root = FrameLayout(this)

        // Draw directly into the accelerated window. A separate hardware layer
        // would cache a full-screen texture that animated tiles invalidate.
        webView = object : WebView(this@MainActivity) {
            private var reportedAcceleration = false

            override fun onDraw(canvas: Canvas) {
                super.onDraw(canvas)
                if (!reportedAcceleration && isAttachedToWindow) {
                    reportedAcceleration = true
                    Log.i("HermesDisplay", "WebView acceleration: view=$isHardwareAccelerated canvas=${canvas.isHardwareAccelerated}")
                }
            }
        }.apply {
            setBackgroundColor(Color.parseColor("#070913"))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }
        root.addView(webView)

        // Sleek dark status / reconnecting overlay (replaces ugly Chromium error pages)
        overlayBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#F0070913"))
            setPadding(dp(48), dp(48), dp(48), dp(48))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        overlayTitle = TextView(this).apply {
            text = "HERMES DISPLAY"
            textSize = 30f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setTextColor(Color.parseColor("#F8FAFC"))
            gravity = Gravity.CENTER
            letterSpacing = 0.14f
        }
        overlaySubtitle = TextView(this).apply {
            text = "Connecting…"
            textSize = 18f
            setTextColor(Color.parseColor("#94A3B8"))
            gravity = Gravity.CENTER
            setPadding(0, dp(12), 0, dp(28))
        }

        val overlayButtons = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
        }
        val retryBtn = makeTvButton("Retry Now", "#7C5CFF") {
            retryDelayMs = 2000L
            connectAndLoad()
        }
        val settingsBtn = makeTvButton("Settings", "#1E293B") {
            openSettings(firstRun = false)
        }
        overlayButtons.addView(retryBtn)
        overlayButtons.addView(View(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(16), dp(1))
        })
        overlayButtons.addView(settingsBtn)

        overlayBox.addView(overlayTitle)
        overlayBox.addView(overlaySubtitle)
        overlayBox.addView(overlayButtons)
        root.addView(overlayBox)

        // Floating TV Remote Quick-HUD (shown on Menu / Back press)
        hudBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(20), dp(14), dp(20), dp(14))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#EB0F1424"))
                cornerRadius = dp(18).toFloat()
                setStroke(dp(1), Color.parseColor("#4494A3B8"))
            }
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
            ).apply {
                bottomMargin = dp(28)
            }
        }
        hudBar.addView(makeTvButton("Settings", "#7C5CFF") {
            hudBar.visibility = View.GONE
            openSettings(firstRun = false)
        })
        hudBar.addView(View(this).apply { layoutParams = LinearLayout.LayoutParams(dp(12), dp(1)) })
        hudBar.addView(makeTvButton("Reconnect", "#0EA5E9") {
            hudBar.visibility = View.GONE
            retryDelayMs = 2000L
            connectAndLoad()
        })
        hudBar.addView(View(this).apply { layoutParams = LinearLayout.LayoutParams(dp(12), dp(1)) })
        hudBar.addView(makeTvButton("Hide", "#1E293B") {
            hudBar.visibility = View.GONE
        })
        root.addView(hudBar)

        setContentView(root)
        // Keep the launch background until the opaque WebView covers the window.
        window.setBackgroundDrawable(null)
    }

    private fun makeTvButton(label: String, hexBg: String, onClick: () -> Unit): Button {
        val normalBg = GradientDrawable().apply {
            setColor(Color.parseColor(hexBg))
            cornerRadius = dp(12).toFloat()
            setStroke(dp(2), Color.TRANSPARENT)
        }
        val focusedBg = GradientDrawable().apply {
            setColor(Color.parseColor(hexBg))
            cornerRadius = dp(12).toFloat()
            setStroke(dp(3), Color.parseColor("#22D3EE"))
        }
        return Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 16f
            setTextColor(Color.WHITE)
            setPadding(dp(22), dp(10), dp(22), dp(10))
            isFocusable = true
            isFocusableInTouchMode = false
            background = normalBg
            setOnFocusChangeListener { _, hasFocus ->
                background = if (hasFocus) focusedBg else normalBg
                scaleX = if (hasFocus) 1.06f else 1.0f
                scaleY = if (hasFocus) 1.06f else 1.0f
            }
            setOnClickListener { onClick() }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val cm = CookieManager.getInstance()
        cm.setAcceptCookie(true)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            cm.setAcceptThirdPartyCookies(webView, true)
        }

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            loadWithOverviewMode = true
            useWideViewPort = true
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            userAgentString = "$userAgentString HermesDisplayTV/1.0"
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean = true
        }

        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                // If the server redirected or rendered the login page (session expired), re-authenticate seamlessly
                view?.evaluateJavascript(
                    "(function(){ return !!document.getElementById('login-form'); })()"
                ) { result ->
                    if (result == "true") {
                        scheduleReconnect("Session expired — re-authenticating…")
                    } else {
                        retryDelayMs = 2000L
                        overlayBox.visibility = View.GONE
                    }
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request == null || request.isForMainFrame) {
                    val desc = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        error?.description?.toString() ?: "Network error"
                    } else "Network error"
                    scheduleReconnect("Connection lost ($desc) — retrying…")
                }
            }

            override fun onReceivedHttpError(
                view: WebView?,
                request: WebResourceRequest?,
                errorResponse: WebResourceResponse?
            ) {
                if (request?.isForMainFrame == true) {
                    val code = errorResponse?.statusCode ?: 0
                    if (code == 401 || code == 403 || code >= 500) {
                        scheduleReconnect("Server returned HTTP $code — retrying…")
                    }
                }
            }

            override fun onRenderProcessGone(
                view: WebView?,
                detail: RenderProcessGoneDetail?
            ): Boolean {
                scheduleReconnect("Display renderer restarted — reconnecting…")
                return true
            }
        }
    }

    private fun showOverlay(title: String, subtitle: String) {
        overlayTitle.text = title
        overlaySubtitle.text = subtitle
        overlayBox.visibility = View.VISIBLE
    }

    private fun connectAndLoad() {
        if (!prefs.isConfigured()) {
            openSettings(firstRun = true)
            return
        }
        if (isConnecting) return
        isConnecting = true
        handler.removeCallbacks(retryRunnable)

        val url = prefs.serverUrl
        val user = prefs.username
        val pass = prefs.password

        showOverlay("HERMES DISPLAY", "Connecting to $url…")

        ioExecutor.execute {
            val result = AuthClient.authenticate(url, user, pass)
            handler.post {
                isConnecting = false
                if (result.ok) {
                    overlaySubtitle.text = "Loading live display…"
                    webView.loadUrl(url)
                } else {
                    scheduleReconnect("Auth/Connection failed: ${result.message}")
                }
            }
        }
    }

    private fun scheduleReconnect(reason: String) {
        showOverlay("RECONNECTING", "$reason (retry in ${retryDelayMs / 1000}s)")
        handler.removeCallbacks(retryRunnable)
        handler.postDelayed(retryRunnable, retryDelayMs)
        retryDelayMs = (retryDelayMs * 1.6).toLong().coerceAtMost(20_000L)
    }

    private fun openSettings(firstRun: Boolean) {
        val intent = Intent(this, SettingsActivity::class.java).apply {
            putExtra("first_run", firstRun)
        }
        startActivityForResult(intent, REQ_SETTINGS)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_SETTINGS) {
            if (prefs.isConfigured()) {
                retryDelayMs = 2000L
                connectAndLoad()
            } else if (resultCode == RESULT_CANCELED) {
                finish()
            }
        }
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        when (keyCode) {
            KeyEvent.KEYCODE_MENU,
            KeyEvent.KEYCODE_INFO,
            KeyEvent.KEYCODE_SETTINGS -> {
                toggleHud()
                return true
            }
            KeyEvent.KEYCODE_BACK -> {
                if (event != null && event.repeatCount > 0) return true
                if (hudBar.visibility == View.VISIBLE) {
                    hudBar.visibility = View.GONE
                    webView.requestFocus()
                    return true
                }
                // Give the dashboard first refusal for editing, dialogs and expanded tiles.
                webView.evaluateJavascript(
                    "document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))"
                ) { unhandled ->
                    if (isFinishing || isDestroyed) return@evaluateJavascript
                    val now = System.currentTimeMillis()
                    if (unhandled == "false") {
                        lastBackPressMs = 0L
                    } else if (now - lastBackPressMs < 2000L) {
                        finish()
                    } else {
                        lastBackPressMs = now
                        toggleHud()
                    }
                }
                return true
            }
        }
        return super.onKeyDown(keyCode, event)
    }

    private fun toggleHud() {
        if (hudBar.visibility == View.VISIBLE) {
            hudBar.visibility = View.GONE
        } else {
            hudBar.visibility = View.VISIBLE
            hudBar.getChildAt(0)?.requestFocus()
        }
    }

    private fun registerNetworkMonitor() {
        try {
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val req = NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build()
            val cb = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    handler.post {
                        if (overlayBox.visibility == View.VISIBLE && prefs.isConfigured()) {
                            retryDelayMs = 2000L
                            connectAndLoad()
                        }
                    }
                }
            }
            cm.registerNetworkCallback(req, cb)
            networkCallback = cb
        } catch (_: Exception) {
            // ignore on restricted devices
        }
    }

    private fun unregisterNetworkMonitor() {
        try {
            val cb = networkCallback ?: return
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            cm.unregisterNetworkCallback(cb)
        } catch (_: Exception) {
            // ignore
        }
    }

    companion object {
        private const val REQ_SETTINGS = 1001
    }
}
