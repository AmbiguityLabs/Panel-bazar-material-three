plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Automatically enable Firebase Google Services plugin when google-services.json is provided
if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

android {
    namespace = "com.panelbazaar.bd"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.panelbazaar.bd"
        minSdk = 24
        targetSdk = 35

        val appVersionCode = (System.getenv("APP_VERSION_CODE")?.toIntOrNull()
            ?: (project.findProperty("APP_VERSION_CODE") as String?)?.toIntOrNull()
            ?: 1).coerceAtLeast(1)
        val appVersionName = (System.getenv("APP_VERSION_NAME")?.takeIf { it.isNotBlank() }
            ?: (project.findProperty("APP_VERSION_NAME") as String?)?.takeIf { it.isNotBlank() }
            ?: "1.0.$appVersionCode")
            .trim()
            .replace("\"", "")

        versionCode = appVersionCode
        versionName = appVersionName

        val webAppUrl = ((project.findProperty("WEB_APP_URL") as String?)?.takeIf { it.isNotBlank() }
            ?: System.getenv("WEB_APP_URL")?.takeIf { it.isNotBlank() }
            ?: "https://appassets.androidplatform.net")
            .trim()
            .trimEnd('/')
            .replace("\"", "")

        val isStandalone = webAppUrl.startsWith("https://appassets.androidplatform.net")
        val githubRepo = (System.getenv("GITHUB_REPOSITORY")?.takeIf { it.isNotBlank() }
            ?: (project.findProperty("GITHUB_REPOSITORY") as String?)?.takeIf { it.isNotBlank() }
            ?: "AmbiguityLabs/Panel-bazaar-website-app")
            .trim()
            .replace("\"", "")

        val updateManifestUrl = (System.getenv("UPDATE_MANIFEST_URL")?.takeIf { it.isNotBlank() }
            ?: if (isStandalone) {
                "https://github.com/$githubRepo/releases/download/latest-apk/update-manifest.json"
            } else {
                "$webAppUrl/api/app-update"
            })
            .trim()
            .replace("\"", "")

        buildConfigField("String", "WEB_APP_URL", "\"$webAppUrl\"")
        buildConfigField("String", "UPDATE_MANIFEST_URL", "\"$updateManifestUrl\"")
        buildConfigField("String", "GITHUB_REPO", "\"$githubRepo\"")
    }

    signingConfigs {
        val ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
        if (!ksPath.isNullOrBlank() && file(ksPath).exists()) {
            create("persistentSigning") {
                storeFile = file(ksPath)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfigs.findByName("persistentSigning")?.let { signingConfig = it }
        }
        debug {
            applicationIdSuffix = ".debug"
            signingConfigs.findByName("persistentSigning")?.let { signingConfig = it }
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    packaging {
        resources {
            excludes += listOf(
                "META-INF/*.version",
                "META-INF/proguard/*",
                "META-INF/LICENSE*",
                "META-INF/NOTICE*",
                "DebugProbesKt.bin",
                "kotlin-tooling-metadata.json"
            )
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.fragment:fragment-ktx:1.8.5")
    implementation("com.google.android.material:material:1.13.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.swiperefreshlayout:swiperefreshlayout:1.1.0")
    implementation("androidx.biometric:biometric:1.1.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.browser:browser:1.8.0")
    implementation("com.google.firebase:firebase-messaging-ktx:24.1.0")
}
