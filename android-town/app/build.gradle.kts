plugins {
    id("com.android.application") version "9.0.1"
}

android {
    namespace = "net.chiikawagta.town"
    compileSdk = 36

    defaultConfig {
        applicationId = "net.chiikawagta.town"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "3.2-preview1"
    }
    buildTypes {
        debug { applicationIdSuffix = ".preview" }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.18.0")
    testImplementation("junit:junit:4.13.2")
}

val web = rootProject.layout.projectDirectory.dir("../prototype")
val townSite = web.dir("dist/android-town/site")
val buildTown by tasks.registering(Exec::class) {
    workingDir(web)
    commandLine(if (System.getProperty("os.name").startsWith("Windows")) "npm.cmd" else "npm", "run", "build", "--", "--android-town")
}

tasks.withType<Test>().configureEach {
    dependsOn(buildTown)
    inputs.dir(townSite).withPathSensitivity(PathSensitivity.RELATIVE)
    systemProperty("town.site", townSite.asFile.absolutePath)
}

abstract class StageTown : DefaultTask() {
    @get:InputDirectory
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val site: DirectoryProperty

    @get:OutputDirectory
    abstract val output: DirectoryProperty

    @get:Inject
    abstract val files: FileSystemOperations

    @TaskAction
    fun sync() {
        files.sync {
            from(site) { into("town") }
            into(output)
        }
    }
}

androidComponents {
    // 継続利用版には別のIDと署名手順を用意する。
    beforeVariants(selector().withBuildType("release")) { it.enable = false }

    onVariants { variant ->
        val stage = tasks.register<StageTown>("stage${variant.name.replaceFirstChar { it.uppercaseChar() }}Town") {
            dependsOn(buildTown)
            // Gradleの差分判定では、出力先にだけ残った旧版を検出できない。
            outputs.upToDateWhen { false }
            site.set(townSite)
        }
        variant.sources.assets?.addGeneratedSourceDirectory(stage, StageTown::output)
    }
}
