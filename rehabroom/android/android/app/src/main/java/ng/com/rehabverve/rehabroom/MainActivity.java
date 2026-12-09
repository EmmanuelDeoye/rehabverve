package ng.com.rehabverve.rehabroom;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        openSessionLink(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        openSessionLink(intent);
    }

    // A link like https://www.rehabverve.com.ng/rehabroom/web/#/join/abcd-efgh-jk opens the join screen in the app.
    private void openSessionLink(Intent intent) {
        if (intent == null || getBridge() == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        String fragment = data.getFragment();
        if (fragment == null || !fragment.startsWith("/")) return;
        WebView web = getBridge().getWebView();
        if (web == null) return;
        web.loadUrl(getBridge().getLocalUrl() + "/index.html#" + fragment);
    }
}
