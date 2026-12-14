import java.net.URL

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Fetch the audio through Wikimedia Commons redirect with an identifying User-Agent.
val downloadAdhan by tasks.registering {
    val audioFile = layout.projectDirectory.file("src/main/res/raw/adhan.ogg")
    outputs.file(audioFile)
    doLast {
        val target = audioFile.asFile
        if (!target.exists()) {
            target.parentFile.mkdirs()
            val connection = URL("https://commons.wikimedia.org/wiki/Special:Redirect/file/Beautiful_adhan.ogg").openConnection()
            connection.setRequestProperty("User-Agent", "AlIttihadPricingAndroid/0.1 (build asset download)")
            connection.getInputStream().use { input ->
                target.outputStream().use { output -> input.copyTo(output) }
            }
        }
    }
}

tasks.named("preBuild").configure { dependsOn(downloadAdhan) }

android {
    namespace = "com.alittihad.pricing"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.alittihad.pricing"
        minSdk = 23
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}