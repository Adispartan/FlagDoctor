import com.flagsmith.FlagsmithClient;
import com.flagsmith.models.Flags;
import com.example.CustomFlags;

class ScopeShadowing {
    private Flags flags;

    void fieldOnly() {
        boolean ok = flags.isFeatureEnabled("field_flag");
    }

    void real(FlagsmithClient client) {
        Flags flags = client.getEnvironmentFlags();
        boolean ok = flags.isFeatureEnabled("scoped_real_flag");
    }

    void unrelated(CustomFlags flags) {
        boolean ignored = flags.isFeatureEnabled("scoped_unrelated_flag");
    }

    void shadowField(CustomFlags flags) {
        boolean ignored = flags.isFeatureEnabled("shadowed_field_flag");
    }

    void clientA(FlagsmithClient client) {
        boolean ok = client.getEnvironmentFlags().isFeatureEnabled("client_a_flag");
    }

    void clientB(CustomFlags client) {
        boolean ignored = client.getEnvironmentFlags().isFeatureEnabled("client_b_flag");
    }
}
