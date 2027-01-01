package com.hermes.display

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.util.concurrent.Executors

class SettingsActivity : Activity() {
    private lateinit var prefs: DisplayPrefs
    private lateinit var urlInput: EditText
    private lateinit var userInput: EditText
    private lateinit var passInput: EditText
    private lateinit var autoStartCheck: CheckBox
    private lateinit var statusLabel: TextView
    private lateinit var connectBtn: Button

    private val handler = Handler(Looper.getMainLooper())
    private val ioExecutor = Executors.newSingleThreadExecutor()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = DisplayPrefs(this)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        buildUi()
    }

    override fun onDestroy() {
        ioExecutor.shutdownNow()
        super.onDestroy()
    }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    private fun buildUi() {
        val scroll = ScrollView(this).apply {
            setBackgroundColor(Color.parseColor("#070913"))
            isFillViewport = true
        }

        val outer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(48), dp(28), dp(48), dp(28))
        }

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(34), dp(28), dp(34), dp(28))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#11172A"))
                cornerRadius = dp(20).toFloat()
                setStroke(dp(1), Color.parseColor("#3394A3B8"))
            }
            layoutParams = LinearLayout.LayoutParams(dp(560), LinearLayout.LayoutParams.WRAP_CONTENT)
        }

        card.addView(TextView(this).apply {
            text = "Hermes Display Setup"
            textSize = 26f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setTextColor(Color.parseColor("#F8FAFC"))
        })
        card.addView(TextView(this).apply {
            text = "Enter your Hermes Display URL and account credentials once."
            textSize = 14f
            setTextColor(Color.parseColor("#94A3B8"))
            setPadding(0, dp(6), 0, dp(20))
        })

        card.addView(makeLabel("SERVER URL"))
        urlInput = makeInput(
            hint = "https://display.example.com",
            initial = prefs.serverUrl,
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
        )
        card.addView(urlInput)

        card.addView(makeLabel("USERNAME"))
        userInput = makeInput(
            hint = "admin",
            initial = prefs.username,
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
        )
        card.addView(userInput)

        card.addView(makeLabel("PASSWORD"))
        passInput = makeInput(
            hint = "Password",
            initial = prefs.password,
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        )
        card.addView(passInput)

        autoStartCheck = CheckBox(this).apply {
            text = "Launch automatically when TV boots"
            isChecked = prefs.autoStart
            setTextColor(Color.parseColor("#E2E8F0"))
            textSize = 15f
            setPadding(dp(8), dp(12), 0, dp(12))
            isFocusable = true
        }
        card.addView(autoStartCheck)

        statusLabel = TextView(this).apply {
            text = ""
            textSize = 14f
            setTextColor(Color.parseColor("#22D3EE"))
            setPadding(0, dp(6), 0, dp(14))
        }
        card.addView(statusLabel)

        val btnRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.END
        }

        val cancelBtn = makeButton("Cancel", "#1E293B") {
            setResult(RESULT_CANCELED)
            finish()
        }
        connectBtn = makeButton("Test & Save", "#7C5CFF") {
            testAndSave()
        }

        btnRow.addView(cancelBtn)
        btnRow.addView(View(this).apply { layoutParams = LinearLayout.LayoutParams(dp(14), dp(1)) })
        btnRow.addView(connectBtn)
        card.addView(btnRow)

        outer.addView(card)
        scroll.addView(outer)
        setContentView(scroll)
        urlInput.requestFocus()
    }

    private fun makeLabel(text: String): TextView = TextView(this).apply {
        this.text = text
        textSize = 11f
        typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
        letterSpacing = 0.08f
        setTextColor(Color.parseColor("#94A3B8"))
        setPadding(0, dp(8), 0, dp(5))
    }

    private fun makeInput(hint: String, initial: String, inputType: Int): EditText {
        val normalBg = GradientDrawable().apply {
            setColor(Color.parseColor("#080B16"))
            cornerRadius = dp(10).toFloat()
            setStroke(dp(1), Color.parseColor("#3394A3B8"))
        }
        val focusBg = GradientDrawable().apply {
            setColor(Color.parseColor("#0B1022"))
            cornerRadius = dp(10).toFloat()
            setStroke(dp(2), Color.parseColor("#22D3EE"))
        }
        return EditText(this).apply {
            this.hint = hint
            setText(initial)
            this.inputType = inputType
            setTextColor(Color.parseColor("#F8FAFC"))
            setHintTextColor(Color.parseColor("#64748B"))
            textSize = 16f
            isSingleLine = true
            setPadding(dp(14), dp(11), dp(14), dp(11))
            background = normalBg
            setOnFocusChangeListener { _, hasFocus ->
                background = if (hasFocus) focusBg else normalBg
            }
        }
    }

    private fun makeButton(label: String, hexBg: String, onClick: () -> Unit): Button {
        val normalBg = GradientDrawable().apply {
            setColor(Color.parseColor(hexBg))
            cornerRadius = dp(10).toFloat()
        }
        val focusBg = GradientDrawable().apply {
            setColor(Color.parseColor(hexBg))
            cornerRadius = dp(10).toFloat()
            setStroke(dp(3), Color.parseColor("#22D3EE"))
        }
        return Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 16f
            setTextColor(Color.WHITE)
            setPadding(dp(24), dp(10), dp(24), dp(10))
            background = normalBg
            isFocusable = true
            setOnFocusChangeListener { _, hasFocus ->
                background = if (hasFocus) focusBg else normalBg
            }
            setOnClickListener { onClick() }
        }
    }

    private fun testAndSave() {
        val url = DisplayPrefs.normalizeUrl(urlInput.text.toString())
        val user = userInput.text.toString().trim()
        val pass = passInput.text.toString()

        if (user.isEmpty() || pass.isEmpty()) {
            statusLabel.setTextColor(Color.parseColor("#FB7185"))
            statusLabel.text = "Username and password are required."
            return
        }

        connectBtn.isEnabled = false
        statusLabel.setTextColor(Color.parseColor("#22D3EE"))
        statusLabel.text = "Testing connection to $url…"

        ioExecutor.execute {
            val res = AuthClient.authenticate(url, user, pass)
            handler.post {
                connectBtn.isEnabled = true
                if (res.ok) {
                    prefs.serverUrl = url
                    prefs.username = user
                    prefs.password = pass
                    prefs.autoStart = autoStartCheck.isChecked
                    statusLabel.setTextColor(Color.parseColor("#34D399"))
                    statusLabel.text = res.message
                    setResult(RESULT_OK)
                    finish()
                } else {
                    statusLabel.setTextColor(Color.parseColor("#FB7185"))
                    statusLabel.text = "Failed: ${res.message}"
                }
            }
        }
    }
}
