import com.flagsmith.FlagsmithClient;
import com.flagsmith.models.Flags;
import com.example.CustomFlags;
import com.example.FeatureFlags;

class ReceiverTypes {
    void run(FlagsmithClient client, CustomFlags custom, FeatureFlags feature) {
        Flags valid = client.getEnvironmentFlags();
        final String FINAL_LOCAL = "final_local_flag";
        String mutableLocal = "mutable_java_flag";
        boolean a = valid.isFeatureEnabled("valid_flag");
        boolean b = custom.isFeatureEnabled("custom_flags_flag");
        boolean c = feature.isFeatureEnabled("feature_flags_flag");
        boolean d = client.getEnvironmentFlags().isFeatureEnabled("chained_valid_flag");
        boolean e = custom.getEnvironmentFlags().isFeatureEnabled("fake_factory_flag");
        boolean f = valid.isFeatureEnabled(FINAL_LOCAL);
        boolean g = valid.isFeatureEnabled(mutableLocal);
    }
}
