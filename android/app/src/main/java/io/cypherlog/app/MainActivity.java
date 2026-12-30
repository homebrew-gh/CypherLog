package io.cypherlog.app;

import android.content.Intent;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(AmberSignerPlugin.class);
    registerPlugin(ReceiptPickerPlugin.class);
    registerPlugin(DailyRemindersPlugin.class);
    registerPlugin(NativeChromePlugin.class);
    registerPlugin(AppLockPlugin.class);
    registerPlugin(ServerOnboardingPlugin.class);
    super.onCreate(savedInstanceState);
    AppLockManager.getInstance(this).onActivityCreated(this);
  }

  @Override
  public void onStart() {
    super.onStart();
    AppLockManager.getInstance(this).onActivityStarted(this);
  }

  @Override
  public void onResume() {
    super.onResume();
    AppLockManager.getInstance(this).onActivityResumed(this);
  }

  @Override
  public void onStop() {
    AppLockManager.getInstance(this).onActivityStopped(this);
    super.onStop();
  }

  @Override
  public void onDestroy() {
    AppLockManager.getInstance(this).onActivityDestroyed(this);
    super.onDestroy();
  }

  @Override
  @SuppressWarnings("deprecation")
  public void startActivityForResult(Intent intent, int requestCode, Bundle options) {
    AppLockManager.getInstance(this).suppressNextBackgroundLockIfChooser(intent);
    super.startActivityForResult(intent, requestCode, options);
  }
}
