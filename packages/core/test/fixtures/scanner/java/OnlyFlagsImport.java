import com.flagsmith.models.Flags;

class OnlyFlagsImport {
    void evaluate(Flags flags) {
        boolean enabled = flags.isFeatureEnabled("only_flags_import_flag");
        String value = flags.getFeatureValue("only_flags_value_flag");
    }
}
