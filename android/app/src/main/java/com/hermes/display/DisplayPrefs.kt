package com.hermes.display

import android.content.Context
import android.content.SharedPreferences

class DisplayPrefs(context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    var serverUrl: String
        get() = prefs.getString(KEY_URL, DEFAULT_URL) ?: DEFAULT_URL
        set(value) = prefs.edit().putString(KEY_URL, normalizeUrl(value)).apply()

    var username: String
        get() = prefs.getString(KEY_USERNAME, "") ?: ""
        set(value) = prefs.edit().putString(KEY_USERNAME, value.trim()).apply()

    var password: String
        get() = prefs.getString(KEY_PASSWORD, "") ?: ""
        set(value) = prefs.edit().putString(KEY_PASSWORD, value).apply()

    var autoStart: Boolean
        get() = prefs.getBoolean(KEY_AUTO_START, true)
        set(value) = prefs.edit().putBoolean(KEY_AUTO_START, value).apply()

    fun isConfigured(): Boolean =
        serverUrl.isNotBlank() && username.isNotBlank() && password.isNotBlank()

    companion object {
        const val PREFS_NAME = "hermes_display_prefs"
        const val KEY_URL = "server_url"
        const val KEY_USERNAME = "username"
        const val KEY_PASSWORD = "password"
        const val KEY_AUTO_START = "auto_start"
        const val DEFAULT_URL = "https://display.example.com"

        fun normalizeUrl(raw: String): String {
            var s = raw.trim()
            if (s.isEmpty()) return DEFAULT_URL
            if (!s.startsWith("http://") && !s.startsWith("https://")) {
                s = "https://$s"
            }
            return s.trimEnd('/')
        }
    }
}
