package io.cypherlog.app;

import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.RectF;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.Preview;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.google.common.util.concurrent.ListenableFuture;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.NotFoundException;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.HybridBinarizer;

import java.nio.ByteBuffer;
import java.util.Collections;
import java.util.EnumMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Local-only QR scanner powered by CameraX and ZXing core (no network or telemetry).
 * WireGuard configs starting with {@code [Interface]} are discarded immediately and never
 * logged or returned in Intent extras.
 */
public class QrScannerActivity extends AppCompatActivity {
  static final String EXTRA_STATUS = "status";
  static final String EXTRA_VALUE = "value";
  static final String STATUS_OK = "ok";
  static final String STATUS_WIREGUARD = "wireguard";
  static final String STATUS_CANCELLED = "cancelled";

  private PreviewView previewView;
  private ExecutorService analysisExecutor;
  private ProcessCameraProvider cameraProvider;
  private MultiFormatReader qrReader;
  private final AtomicBoolean handled = new AtomicBoolean(false);

  @Override
  protected void onCreate(@Nullable Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);

    Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class);
    hints.put(DecodeHintType.POSSIBLE_FORMATS, Collections.singletonList(BarcodeFormat.QR_CODE));
    qrReader = new MultiFormatReader();
    qrReader.setHints(hints);

    analysisExecutor = Executors.newSingleThreadExecutor();
    setContentView(buildContentView());
    startCamera();
  }

  private View buildContentView() {
    FrameLayout root = new FrameLayout(this);
    root.setBackgroundColor(Color.BLACK);

    previewView = new PreviewView(this);
    previewView.setImplementationMode(PreviewView.ImplementationMode.COMPATIBLE);
    root.addView(
      previewView,
      new FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT
      )
    );

    View overlay = new View(this) {
      private final Paint scrimPaint = new Paint();
      private final Paint clearPaint = new Paint();
      private final Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
      private final RectF frameRect = new RectF();

      {
        scrimPaint.setColor(Color.argb(145, 0, 0, 0));
        clearPaint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR));
        borderPaint.setColor(Color.WHITE);
        borderPaint.setStyle(Paint.Style.STROKE);
        borderPaint.setStrokeWidth(dp(3));
        setLayerType(LAYER_TYPE_SOFTWARE, null);
      }

      @Override
      protected void onDraw(@NonNull Canvas canvas) {
        super.onDraw(canvas);
        float w = getWidth();
        float h = getHeight();
        float boxSize = Math.min(w, h) * 0.68f;
        float left = (w - boxSize) / 2f;
        float top = (h - boxSize) / 2f - dp(20);
        float radius = dp(18);
        frameRect.set(left, top, left + boxSize, top + boxSize);

        canvas.drawRect(0, 0, w, h, scrimPaint);
        canvas.drawRoundRect(frameRect, radius, radius, clearPaint);
        canvas.drawRoundRect(frameRect, radius, radius, borderPaint);
      }
    };
    root.addView(
      overlay,
      new FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT
      )
    );

    LinearLayout controls = new LinearLayout(this);
    controls.setOrientation(LinearLayout.VERTICAL);
    controls.setGravity(Gravity.CENTER_HORIZONTAL);
    int padH = dp(24);
    int padV = dp(28);
    controls.setPadding(padH, padV, padH, padV);

    TextView prompt = new TextView(this);
    prompt.setText("Scan the QR code from CypherLog's Interfaces tab");
    prompt.setTextColor(Color.WHITE);
    prompt.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
    prompt.setGravity(Gravity.CENTER);
    LinearLayout.LayoutParams promptLp = new LinearLayout.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.WRAP_CONTENT
    );
    promptLp.bottomMargin = dp(18);
    controls.addView(prompt, promptLp);

    Button cancelButton = new Button(this);
    cancelButton.setText("Cancel");
    cancelButton.setAllCaps(false);
    cancelButton.setTextColor(Color.WHITE);
    GradientDrawable bg = new GradientDrawable();
    bg.setColor(Color.argb(190, 30, 41, 59));
    bg.setCornerRadius(dp(999));
    bg.setStroke(dp(1), Color.argb(120, 255, 255, 255));
    cancelButton.setBackground(bg);
    cancelButton.setPadding(dp(28), dp(12), dp(28), dp(12));
    cancelButton.setOnClickListener(v -> finishWithStatus(STATUS_CANCELLED, null));
    controls.addView(
      cancelButton,
      new LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.WRAP_CONTENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      )
    );

    FrameLayout.LayoutParams controlsLp = new FrameLayout.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.WRAP_CONTENT,
      Gravity.BOTTOM
    );
    root.addView(controls, controlsLp);

    ViewCompat.setOnApplyWindowInsetsListener(controls, (v, insets) -> {
      Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
      v.setPadding(padH + bars.left, padV, padH + bars.right, padV + bars.bottom);
      return insets;
    });

    return root;
  }

  private void startCamera() {
    ListenableFuture<ProcessCameraProvider> future = ProcessCameraProvider.getInstance(this);
    future.addListener(() -> {
      if (isFinishing() || isDestroyed()) {
        return;
      }
      try {
        cameraProvider = future.get();
        Preview preview = new Preview.Builder().build();
        preview.setSurfaceProvider(previewView.getSurfaceProvider());

        ImageAnalysis analysis = new ImageAnalysis.Builder()
          .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
          .build();
        analysis.setAnalyzer(analysisExecutor, this::analyzeImage);

        cameraProvider.unbindAll();
        cameraProvider.bindToLifecycle(
          this,
          CameraSelector.DEFAULT_BACK_CAMERA,
          preview,
          analysis
        );
      } catch (Exception e) {
        finishWithStatus(STATUS_CANCELLED, null);
      }
    }, ContextCompat.getMainExecutor(this));
  }

  private void analyzeImage(@NonNull ImageProxy image) {
    try {
      if (handled.get() || image.getPlanes().length == 0) {
        return;
      }
      ImageProxy.PlaneProxy plane = image.getPlanes()[0];
      ByteBuffer buffer = plane.getBuffer();
      int rowStride = plane.getRowStride();
      int pixelStride = plane.getPixelStride();
      int width = image.getWidth();
      int height = image.getHeight();
      if (width <= 0 || height <= 0) {
        return;
      }

      byte[] yData = new byte[width * height];
      if (pixelStride == 1 && rowStride == width) {
        int remaining = Math.min(buffer.remaining(), yData.length);
        buffer.get(yData, 0, remaining);
      } else {
        byte[] row = new byte[rowStride];
        for (int y = 0; y < height; y++) {
          int rowStart = y * rowStride;
          if (rowStart >= buffer.limit()) {
            break;
          }
          buffer.position(rowStart);
          int toRead = Math.min(rowStride, buffer.remaining());
          buffer.get(row, 0, toRead);
          int outOffset = y * width;
          for (int x = 0; x < width; x++) {
            int idx = x * pixelStride;
            yData[outOffset + x] = idx < toRead ? row[idx] : 0;
          }
        }
      }

      PlanarYUVLuminanceSource source = new PlanarYUVLuminanceSource(
        yData,
        width,
        height,
        0,
        0,
        width,
        height,
        false
      );
      String decoded = decodeQr(source);
      if (decoded != null && handled.compareAndSet(false, true)) {
        handleDecodedValue(decoded);
      }
    } finally {
      image.close();
    }
  }

  @Nullable
  private String decodeQr(PlanarYUVLuminanceSource source) {
    try {
      Result result = qrReader.decodeWithState(new BinaryBitmap(new HybridBinarizer(source)));
      return result != null ? result.getText() : null;
    } catch (NotFoundException e) {
      try {
        Result inverted = qrReader.decodeWithState(
          new BinaryBitmap(new HybridBinarizer(source.invert()))
        );
        return inverted != null ? inverted.getText() : null;
      } catch (NotFoundException ignored) {
        return null;
      }
    } finally {
      qrReader.reset();
    }
  }

  private void handleDecodedValue(@NonNull String rawValue) {
    String trimmed = stripBomAndTrim(rawValue);
    if (trimmed.startsWith("[Interface]")) {
      // WireGuard QR codes contain private keys: discard immediately without logging or forwarding.
      runOnUiThread(() -> finishWithStatus(STATUS_WIREGUARD, null));
      return;
    }
    runOnUiThread(() -> finishWithStatus(STATUS_OK, rawValue));
  }

  private static String stripBomAndTrim(@NonNull String value) {
    String cleaned = (!value.isEmpty() && value.charAt(0) == '\uFEFF')
      ? value.substring(1)
      : value;
    return cleaned.trim();
  }

  private void finishWithStatus(@NonNull String status, @Nullable String value) {
    Intent data = new Intent();
    data.putExtra(EXTRA_STATUS, status);
    if (value != null) {
      data.putExtra(EXTRA_VALUE, value);
    }
    setResult(RESULT_OK, data);
    finish();
  }

  private int dp(int value) {
    return Math.round(
      TypedValue.applyDimension(
        TypedValue.COMPLEX_UNIT_DIP,
        value,
        getResources().getDisplayMetrics()
      )
    );
  }

  @Override
  protected void onDestroy() {
    if (cameraProvider != null) {
      cameraProvider.unbindAll();
      cameraProvider = null;
    }
    if (analysisExecutor != null) {
      analysisExecutor.shutdownNow();
      analysisExecutor = null;
    }
    super.onDestroy();
  }
}
