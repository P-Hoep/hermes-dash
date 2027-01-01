package com.hermes.display

import android.webkit.CookieManager
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class AuthResult(
    val ok: Boolean,
    val message: String,
    val cookieHeader: String? = null,
    val user: String? = null,
)

object AuthClient {
    fun authenticate(serverUrl: String, username: String, password: String): AuthResult {
        val base = DisplayPrefs.normalizeUrl(serverUrl)
        var conn: HttpURLConnection? = null
        return try {
            val url = URL("$base/auth/login")
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 10_000
                readTimeout = 10_000
                doOutput = true
                doInput = true
                instanceFollowRedirects = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", "HermesDisplayTV/1.0")
            }

            val payload = JSONObject().apply {
                put("username", username)
                put("password", password)
            }.toString()

            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(payload)
                writer.flush()
            }

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val body = if (stream != null) {
                BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).use { it.readText() }
            } else ""

            if (code !in 200..299) {
                val errMsg = try {
                    JSONObject(body).optString("error", "HTTP $code")
                } catch (_: Exception) {
                    "HTTP $code"
                }
                return AuthResult(false, errMsg)
            }

            val setCookies = conn.headerFields["Set-Cookie"]
                ?: conn.headerFields["set-cookie"]
                ?: emptyList()

            val cm = CookieManager.getInstance()
            cm.setAcceptCookie(true)
            var matchedCookie: String? = null
            for (rawCookie in setCookies) {
                cm.setCookie(base, rawCookie)
                if (rawCookie.contains("hermes_dash_session=")) {
                    matchedCookie = rawCookie
                }
            }
            // Fallback: if Set-Cookie header wasn't exposed by proxy, use sessionToken from JSON body
            val json = try { JSONObject(body) } catch (_: Exception) { JSONObject() }
            val sessionToken = json.optString("sessionToken", "")
            if (matchedCookie == null && sessionToken.isNotBlank()) {
                val synthetic = "hermes_dash_session=$sessionToken; Path=/; SameSite=Lax"
                cm.setCookie(base, synthetic)
                matchedCookie = synthetic
            }
            cm.flush()

            AuthResult(
                ok = true,
                message = "Connected as ${json.optString("user", username)}",
                cookieHeader = matchedCookie,
                user = json.optString("user", username),
            )
        } catch (e: Exception) {
            AuthResult(false, e.message ?: "Connection failed")
        } finally {
            conn?.disconnect()
        }
    }
}
