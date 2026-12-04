package ph.edu.smcbi.comlab;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ComLabPrintPlugin.class);
        registerPlugin(ComLabDevicePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
