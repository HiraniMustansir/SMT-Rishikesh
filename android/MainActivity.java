package app.detour.journal;
import android.app.*;
import android.content.*;
import android.net.*;
import android.graphics.Color;
import android.os.Bundle;
import android.view.*;
import android.widget.*;
import android.webkit.*;
import android.print.PrintManager;
import java.io.*;


public class MainActivity extends Activity {
  private static final String DEMO="https://appassets.androidplatform.net";
  private WebView web;
  private String origin;
  private byte[] download;
  public class Export {
    @JavascriptInterface public void save(String data,String mime) {
      if(!mime.matches("text/csv|application/pdf|image/jpeg|image/png")||data.length()>8000000)return;
      byte[] bytes;try{bytes=android.util.Base64.decode(data,android.util.Base64.DEFAULT);}catch(IllegalArgumentException e){return;}
      runOnUiThread(()->{
        download=bytes;
        Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime);
        intent.putExtra(Intent.EXTRA_TITLE,"Detour."+mime.substring(mime.indexOf('/')+1));
        startActivityForResult(intent,11);
      });
    }
  }
  private ValueCallback<Uri[]> picker;
  private SharedPreferences prefs;
  public void onCreate(Bundle state) {
    super.onCreate(state);
    prefs=getSharedPreferences("settings",MODE_PRIVATE);
    getWindow().setStatusBarColor(Color.rgb(18,61,53));
    getWindow().setNavigationBarColor(Color.WHITE);
    web=new WebView(this);
    FrameLayout root=new FrameLayout(this);
    root.setBackgroundColor(Color.rgb(18,61,53));
    root.addView(web);
    setContentView(root);
    web.addJavascriptInterface(new Export(),"AndroidExport");
    if(android.os.Build.VERSION.SDK_INT>=35) root.setOnApplyWindowInsetsListener((v,w)->{
      android.graphics.Insets in=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
      v.setPadding(in.left,in.top,in.right,in.bottom);
      return WindowInsets.CONSUMED;
    });
    WebSettings s=web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    s.setUserAgentString(s.getUserAgentString()+" DetourAndroid/1");
    web.setWebChromeClient(new WebChromeClient(){
      public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params){
        if(picker!=null) picker.onReceiveValue(null);
        picker=cb;
        Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        pick.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/pdf","image/jpeg","image/png"});
        startActivityForResult(pick,10);return true;
      }
      public boolean onJsConfirm(WebView w,String url,String msg,JsResult result){
        new AlertDialog.Builder(MainActivity.this).setTitle("Detour").setMessage(msg)
          .setPositiveButton("Confirm",(d,i)->result.confirm()).setNegativeButton("Cancel",(d,i)->result.cancel())
          .setOnCancelListener(d->result.cancel()).show();return true;
      }
      public boolean onJsPrompt(WebView w,String url,String msg,String value,JsPromptResult result){
        EditText input=new EditText(MainActivity.this);input.setText(value);
        new AlertDialog.Builder(MainActivity.this).setTitle("Detour").setMessage(msg).setView(input)
          .setPositiveButton("OK",(d,i)->result.confirm(input.getText().toString())).setNegativeButton("Cancel",(d,i)->result.cancel())
          .setOnCancelListener(d->result.cancel()).show();return true;
      }
      public boolean onJsAlert(WebView w,String url,String msg,JsResult result){
        new AlertDialog.Builder(MainActivity.this).setMessage(msg).setPositiveButton("OK",(d,i)->result.confirm()).setOnCancelListener(d->result.cancel()).show();return true;
      }
    });
    web.setWebViewClient(new WebViewClient(){
      public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest request){
        Uri u=request.getUrl();
        if(u.getHost()==null||!u.getHost().endsWith(".androidplatform.net")) return null;
        String file=u.getPath().substring(1);
        if(file.isEmpty())file="index.html";
        String mime=MimeTypeMap.getSingleton().getMimeTypeFromExtension(MimeTypeMap.getFileExtensionFromUrl(file));
        if(file.endsWith(".js"))mime="application/javascript";
        if(file.endsWith(".svg"))mime="image/svg+xml";
        try{return new WebResourceResponse(mime==null?"application/octet-stream":mime,"UTF-8",getAssets().open(file));}
        catch(Exception e){return new WebResourceResponse("text/plain","UTF-8",null);}
      }
      public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest request){
        Uri u=request.getUrl();String target=u.toString();
        if(target.startsWith("https://appassets.androidplatform.net/"))return false;
        if("detour".equals(u.getScheme())&&"join".equals(u.getHost())&&DEMO.equals(origin)){
          String host=u.getQueryParameter("host");
          if(host==null||!host.matches("[a-zA-Z0-9.-]+(:[0-9]+)?"))return true;
          String url="https://"+host;
          prefs.edit().putString("role","Viewer".equals(u.getQueryParameter("role"))?"Viewer":"Crew")
            .putString("origin",url).apply();
          launch(url);
          return true;
        }
        if(target.equals("detour://connect")){settings();return true;}
        if(target.equals("detour://print")){
          ((PrintManager)getSystemService(PRINT_SERVICE)).print("Detour",web.createPrintDocumentAdapter("Detour"),null);return true;
        }
        if("tel".equals(u.getScheme())||"https".equals(u.getScheme())){
          try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception ignored){}
        }
        return true;
      }
    });
    web.setDownloadListener((url,ua,cd,mime,size)->{
      if(url.startsWith("https://"))startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));
    });
    launch(prefs.getString("origin",DEMO));
  }
  void launch(String url){
    origin=url;
    if(DEMO.equals(url)){web.loadUrl(DEMO+"/");return;}
    String id=java.util.UUID.nameUUIDFromBytes(url.getBytes()).toString();
    web.loadUrl("https://"+id+".androidplatform.net/?role="+prefs.getString("role","Crew")+"#"+Uri.encode(url));
  }
  void settings(){
    EditText input=new EditText(this);
    input.setHint("https://your-server.example");
    if(!DEMO.equals(origin))input.setText(origin);
    new AlertDialog.Builder(this).setTitle("Connect your crew").setMessage("Use the same trusted HTTPS server on all three phones. Demo data stays on this phone. Sign out before switching servers.").setView(input)
      .setPositiveButton("Connect",(d,i)->{
        Uri u=Uri.parse(input.getText().toString().trim());
        if(!"https".equals(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null||!u.getEncodedAuthority().matches("[a-zA-Z0-9.-]+(:[0-9]+)?")){Toast.makeText(this,"Enter an HTTPS address",Toast.LENGTH_LONG).show();return;}
        String url="https://"+u.getEncodedAuthority();
        prefs.edit().putString("origin",url).apply();launch(url);
      }).setNeutralButton("Local demo",(d,i)->{prefs.edit().clear().apply();launch(DEMO);}).setNegativeButton("Cancel",null).show();
  }
  protected void onActivityResult(int req,int result,Intent data){
    if(req==11&&download!=null){
      if(result==RESULT_OK&&data!=null)try(OutputStream out=getContentResolver().openOutputStream(data.getData())){out.write(download);}
      catch(Exception e){Toast.makeText(this,"Could not save file",Toast.LENGTH_LONG).show();}
      download=null;
    }
    if(req==10&&picker!=null){picker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));picker=null;}
  }
  public void onBackPressed(){
    web.evaluateJavascript("(function(){let d=document.querySelector('dialog[open]');if(d){d.querySelector('button').click();return true}let b=document.querySelector('nav button[aria-label=Home]');if(b&&!b.hasAttribute('aria-current')){b.click();return true}return false})()",r->{if(!"true".equals(r))moveTaskToBack(true);});
  }
}
