package com.timeflow.mobile;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TimeflowNativeTimerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
