import com.example.CustomFlags;

class NoSdkImport {
    void run(CustomFlags flags) {
        flags.isFeatureEnabled("no_sdk_flag");
        flags.getEnvironmentFlags().isFeatureEnabled("no_sdk_factory_flag");
    }
}
