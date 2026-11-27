import com.flagsmith.FlagsmithClient;

class OnlyClientImport {
    void evaluate(FlagsmithClient client) {
        boolean chained = client.getEnvironmentFlags().isFeatureEnabled("only_client_chain_flag");
        var flags = client.getEnvironmentFlags();
        boolean assigned = flags.isFeatureEnabled("only_client_assigned_flag");
    }
}
