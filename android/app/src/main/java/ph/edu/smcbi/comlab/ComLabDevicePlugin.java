package ph.edu.smcbi.comlab;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.UUID;

@CapacitorPlugin(name = "ComLabDevice")
public class ComLabDevicePlugin extends Plugin {
    @PluginMethod
    public synchronized void getInfo(PluginCall call) {
        SharedPreferences preferences = getContext().getSharedPreferences("lab-book-installation", Context.MODE_PRIVATE);
        String installationId = preferences.getString("installation-id", null);
        if (installationId == null) {
            installationId = UUID.randomUUID().toString();
            if (!preferences.edit().putString("installation-id", installationId).commit()) {
                call.reject("Could not save the installation ID.");
                return;
            }
        }
        JSObject info = new JSObject();
        info.put("installationId", installationId);
        info.put("model", Build.MODEL);
        info.put("androidVersion", Build.VERSION.RELEASE);
        call.resolve(info);
    }
}
