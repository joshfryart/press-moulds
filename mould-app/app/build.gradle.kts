plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val runNumber = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()

android {
    namespace = "art.joshfry.mouldmaker"
    compileSdk = 35

    defaultConfig {
        applicationId = "art.joshfry.mouldmaker"
        minSdk = 26
        targetSdk = 35
        versionCode = runNumber
        versionName = "0.1.$runNumber"
        // tests only: a stand-in for Etsy to talk to. Empty in every release, which then uses the real one
        buildConfigField("String", "ETSY_BASE", "\"${System.getenv("ETSY_STANDIN") ?: ""}\"")
    }

    // The fixed Mould Maker key (from CI) lets each update install over the last one and keep the app's data.
    // Without it the build machine's debug key is used, which changes every run.
    val keystoreFile: String? = System.getenv("KEYSTORE_FILE")
    signingConfigs {
        create("fixed") {
            if (keystoreFile != null) {
                storeFile = file(keystoreFile)
                storePassword = System.getenv("KEYSTORE_PASS")
                keyAlias = System.getenv("KEY_ALIAS") ?: "mouldmaker"
                keyPassword = System.getenv("KEYSTORE_PASS")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName(if (keystoreFile != null) "fixed" else "debug")
        }
    }

    buildFeatures { buildConfig = true }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
}

dependencies {
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.core:core-ktx:1.15.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
