import com.flagsmith.FlagsmithClient;
import com.flagsmith.models.Flags;

public class Demo {
    private static final String JAVA_FLAG = "java_constant_flag";

    public void run(FlagsmithClient client) {
        Flags flags = client.getEnvironmentFlags();
        boolean enabled = flags.isFeatureEnabled("java_literal_flag");
        String value = flags.getFeatureValue(JAVA_FLAG);
        boolean dynamic = flags.isFeatureEnabled(makeName());
        other.isFeatureEnabled("unrelated_java_call");
        boolean chained = client.getEnvironmentFlags().isFeatureEnabled("chained_flag");
    }
}
