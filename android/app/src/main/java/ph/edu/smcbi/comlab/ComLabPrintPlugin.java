package ph.edu.smcbi.comlab;

import android.content.Context;
import android.print.PrintManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ComLabPrint")
public class ComLabPrintPlugin extends Plugin {
    @PluginMethod
    public void print(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                manager.print("ComLab PC QR codes", getBridge().getWebView().createPrintDocumentAdapter("ComLab PC QR codes"), null);
                call.resolve();
            } catch (Exception error) {
                call.reject("Could not open Android printing.", error);
            }
        });
    }
}
