#include <GLES2/gl2.h>
#include <GLFW/glfw3.h>
#include <emscripten.h>
#include <emscripten/html5.h>
#include <cmath>
#include <iostream>
#include "shaders.h"

constexpr int FBO_SIZE = 256;

GLFWwindow *window = nullptr;
GLuint baseProg = 0, blurProg = 0, finalProg = 0;
GLuint fbo[2] = {0, 0};
GLuint fboTex[2] = {0, 0};
GLuint quadVbo = 0;

// Uniform-локации
struct {
  GLint flow, time, seed, huePhase, darkMode, audioBass, audioMid, audioPulse,
      audioRot, c0, c1, c2, c3;
} uBase;

struct {
  GLint tex, texelSize, offset;
} uBlur;

struct {
  GLint tex, flow, time, res, mouse, mouseVel, pageOffset, scrollPos,
      distortion, swirl, darkMode, audioBass, audioMid, audioHigh, audioPulse,
      audioRot, audioStretch, audioRipplePhase, photoFlowVel, photoFlowPos,
      photoLoopPulse, pulseCenter, pulseWaves, reducedMotion;
} uFinal;

// Состояние анимации
float targetDistortion = 0.0f, currentDistortion = 0.0f;
float targetMouseX = 0.0f, targetMouseY = 0.0f;
float currentMouseX = 0.0f, currentMouseY = 0.0f;
float prevMouseX = 0.0f, prevMouseY = 0.0f;
bool hasReceivedMouse = false;
float mouseVelX = 0.0f, mouseVelY = 0.0f;
float huePhase = 0.0f;
float sceneSeed = 0.0f;
float targetDarkMode = 0.0f, currentDarkMode = 0.0f;
float targetPageOffset = 0.0f, currentPageOffset = 0.0f;
float reducedMotionFlag = 0.0f;

// Ленивый тягучий 2D-скролл (остаётся на месте, работает по X и Y)
float targetScrollX = 0.0f, targetScrollY = 0.0f;
float currentScrollX = 0.0f, currentScrollY = 0.0f;

// Физика течения (вперёд-назад) и вихря
float flowTime = 0.0f;
float swirlVelocity = 0.0f;
float currentSwirl = 0.0f;
double lastFrameMs = 0.0;
bool isTabHidden = false;
bool isExternallyPaused = false;
bool isMainLoopPaused = false;

// Аудио-реактивность (вращение, пульс-увеличение, эластичное растяжение, рябь в такт)
float targetAudioBass = 0.0f, targetAudioMid = 0.0f;
float targetAudioHigh = 0.0f, targetAudioPulse = 0.0f;
float audioBass = 0.0f, audioMid = 0.0f;
float audioHigh = 0.0f, audioPulse = 0.0f;
float audioRotAngle = 0.0f, audioRotVel = 0.0f;
float audioStretchPhase = 0.0f, audioStretchAngle = 0.0f, audioStretchAmt = 0.0f;
float audioRipplePhase = 0.0f;

// Реакция на скролл и закольцовывание галереи Photos
float targetPhotoFlowVel = 0.0f;
float currentPhotoFlowVel = 0.0f;
float photoFlowPos = 0.0f;
float photoLoopPulse = 0.0f;

// Два независимых радиальных кольца давления от «бзз-бзз» пейджера (Contact)
float pulseCenterX = 0.5f, pulseCenterY = 0.5f;
float pulseAmpA = 0.0f, pulseRadA = 0.0f;
float pulseAmpB = 0.0f, pulseRadB = 0.0f;
int nextPulseSlot = 0;

float targetPalette[4][3] = {{0.925f, 0.918f, 0.900f},
                             {0.840f, 0.720f, 0.790f},
                             {0.680f, 0.790f, 0.875f},
                             {0.770f, 0.735f, 0.865f}};
float currentPalette[4][3] = {{0.925f, 0.918f, 0.900f},
                              {0.840f, 0.720f, 0.790f},
                              {0.680f, 0.790f, 0.875f},
                              {0.770f, 0.735f, 0.865f}};

GLuint compileShader(GLenum type, const char *source) {
  GLuint shader = glCreateShader(type);
  glShaderSource(shader, 1, &source, nullptr);
  glCompileShader(shader);
  GLint compiled = 0;
  glGetShaderiv(shader, GL_COMPILE_STATUS, &compiled);
  if (!compiled) {
    char log[512];
    glGetShaderInfoLog(shader, 512, nullptr, log);
    std::cerr << "Shader compile error: " << log << std::endl;
    glDeleteShader(shader);
    return 0;
  }
  return shader;
}

GLuint createProgram(const char *vsSrc, const char *fsSrc) {
  GLuint vs = compileShader(GL_VERTEX_SHADER, vsSrc);
  GLuint fs = compileShader(GL_FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs)
    return 0;

  GLuint prog = glCreateProgram();
  glAttachShader(prog, vs);
  glAttachShader(prog, fs);
  glBindAttribLocation(prog, 0, "a_position");
  glLinkProgram(prog);

  GLint linked = 0;
  glGetProgramiv(prog, GL_LINK_STATUS, &linked);
  glDeleteShader(vs);
  glDeleteShader(fs);
  if (!linked) {
    glDeleteProgram(prog);
    return 0;
  }
  return prog;
}

void initFBOs() {
  glGenFramebuffers(2, fbo);
  glGenTextures(2, fboTex);

  for (int i = 0; i < 2; i++) {
    glBindTexture(GL_TEXTURE_2D, fboTex[i]);
    glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA, FBO_SIZE, FBO_SIZE, 0, GL_RGBA,
                 GL_UNSIGNED_BYTE, nullptr);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);

    glBindFramebuffer(GL_FRAMEBUFFER, fbo[i]);
    glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D,
                           fboTex[i], 0);
  }
  glBindFramebuffer(GL_FRAMEBUFFER, 0);
}

void syncMainLoopState() {
  bool shouldPause = isTabHidden || isExternallyPaused;
  if (shouldPause && !isMainLoopPaused) {
    isMainLoopPaused = true;
    emscripten_pause_main_loop();
  } else if (!shouldPause && isMainLoopPaused) {
    isMainLoopPaused = false;
    lastFrameMs = emscripten_get_now();
    emscripten_resume_main_loop();
  }
}

EM_BOOL onVisibilityChange(int, const EmscriptenVisibilityChangeEvent *e,
                           void *) {
  isTabHidden = e && e->hidden != 0;
  syncMainLoopState();
  return EM_FALSE;
}

extern "C" {
EMSCRIPTEN_KEEPALIVE
void setPaused(int paused) {
  isExternallyPaused = paused != 0;
  syncMainLoopState();
}

EMSCRIPTEN_KEEPALIVE
void setReducedMotion(int reduced) {
  reducedMotionFlag = reduced != 0 ? 1.0f : 0.0f;
  if (reduced != 0) {
    pulseAmpA = 0.0f;
    pulseAmpB = 0.0f;
    photoLoopPulse = 0.0f;
    targetPhotoFlowVel = 0.0f;
  }
}

EMSCRIPTEN_KEEPALIVE
void setDistortion(float value) {
  if (value > 0.7f)
    value = 0.7f;
  if (value < 0.0f)
    value = 0.0f;
  targetDistortion = value;
}

EMSCRIPTEN_KEEPALIVE
void setMouse(float x, float y) {
  if (!hasReceivedMouse) {
    currentMouseX = x;
    currentMouseY = y;
    prevMouseX = x;
    prevMouseY = y;
    hasReceivedMouse = true;
  }
  targetMouseX = x;
  targetMouseY = y;
}

EMSCRIPTEN_KEEPALIVE
void resetMouseVelocity() {
  prevMouseX = targetMouseX;
  prevMouseY = targetMouseY;
  mouseVelX = 0.0f;
  mouseVelY = 0.0f;
  hasReceivedMouse = false;
}

EMSCRIPTEN_KEEPALIVE
void setHuePhase(float phase) { huePhase = phase; }

EMSCRIPTEN_KEEPALIVE
void setDarkMode(float dark) { targetDarkMode = dark > 0.5f ? 1.0f : 0.0f; }

EMSCRIPTEN_KEEPALIVE
void triggerSwirl(float strength) {
  if (reducedMotionFlag > 0.5f)
    return;
  swirlVelocity += strength * 2.8f;
}

EMSCRIPTEN_KEEPALIVE
void addScroll(float dx, float dy) {
  targetScrollX += dx;
  targetScrollY += dy;
}

EMSCRIPTEN_KEEPALIVE
void setPalette(float r0, float g0, float b0, float r1, float g1, float b1,
                float r2, float g2, float b2, float r3, float g3, float b3) {
  targetPalette[0][0] = r0;
  targetPalette[0][1] = g0;
  targetPalette[0][2] = b0;
  targetPalette[1][0] = r1;
  targetPalette[1][1] = g1;
  targetPalette[1][2] = b1;
  targetPalette[2][0] = r2;
  targetPalette[2][1] = g2;
  targetPalette[2][2] = b2;
  targetPalette[3][0] = r3;
  targetPalette[3][1] = g3;
  targetPalette[3][2] = b3;
}

EMSCRIPTEN_KEEPALIVE
void setPageOffset(float offset) { targetPageOffset = offset; }

EMSCRIPTEN_KEEPALIVE
void setAudio(float bass, float mid, float high, float pulse) {
  auto clamp01 = [](float v) {
    if (!(v >= 0.0f))
      return 0.0f;
    return v > 1.0f ? 1.0f : v;
  };
  if (reducedMotionFlag > 0.5f) {
    targetAudioBass = 0.0f;
    targetAudioMid = 0.0f;
    targetAudioHigh = 0.0f;
    targetAudioPulse = 0.0f;
    return;
  }
  targetAudioBass = clamp01(bass);
  targetAudioMid = clamp01(mid);
  targetAudioHigh = clamp01(high);
  targetAudioPulse = clamp01(pulse);
}

EMSCRIPTEN_KEEPALIVE
void setPhotoFlow(float flowVel, float loopImpulse) {
  if (reducedMotionFlag > 0.5f) {
    targetPhotoFlowVel = 0.0f;
    return;
  }
  if (!std::isfinite(flowVel))
    flowVel = 0.0f;
  if (flowVel > 2.2f)
    flowVel = 2.2f;
  if (flowVel < -2.2f)
    flowVel = -2.2f;
  targetPhotoFlowVel = flowVel;
  if (std::isfinite(loopImpulse) && loopImpulse > 0.01f) {
    float next = photoLoopPulse + loopImpulse;
    photoLoopPulse = next > 1.0f ? 1.0f : next;
  }
}

EMSCRIPTEN_KEEPALIVE
void triggerPagerPulse(float strength, float cx, float cy) {
  if (reducedMotionFlag > 0.5f)
    return;
  if (!std::isfinite(strength) || strength <= 0.0f)
    return;
  if (strength > 1.5f)
    strength = 1.5f;
  if (std::isfinite(cx))
    pulseCenterX = cx < 0.05f ? 0.05f : (cx > 0.95f ? 0.95f : cx);
  if (std::isfinite(cy))
    pulseCenterY = cy < 0.05f ? 0.05f : (cy > 0.95f ? 0.95f : cy);

  if (nextPulseSlot == 0) {
    pulseAmpA = strength;
    pulseRadA = 0.02f;
    nextPulseSlot = 1;
  } else {
    pulseAmpB = strength;
    pulseRadB = 0.02f;
    nextPulseSlot = 0;
  }
}

EMSCRIPTEN_KEEPALIVE
void clearPagerPulse() {
  pulseAmpA *= 0.25f;
  pulseAmpB *= 0.25f;
}
}

void renderFrame() {
  if (isTabHidden || isExternallyPaused)
    return;

  double nowMs = emscripten_get_now();
  float dt = static_cast<float>((nowMs - lastFrameMs) / 1000.0);
  if (dt < 0.0f || dt > 0.1f)
    dt = 0.016f;
  lastFrameMs = nowMs;

  float nowSec = static_cast<float>(nowMs / 1000.0);
  float motionScale = reducedMotionFlag > 0.5f ? 0.0f : 1.0f;

  auto smoothAR = [dt](float current, float target, float attack, float release) {
    float rate = target > current ? attack : release;
    return current + (target - current) * (1.0f - std::exp(-rate * dt));
  };

  audioBass = smoothAR(audioBass, targetAudioBass * motionScale, 26.0f, 5.5f);
  audioMid = smoothAR(audioMid, targetAudioMid * motionScale, 16.0f, 4.8f);
  audioHigh = smoothAR(audioHigh, targetAudioHigh * motionScale, 20.0f, 6.5f);
  audioPulse = smoothAR(audioPulse, targetAudioPulse * motionScale, 34.0f, 4.5f);

  float rotImpulse = audioBass * 0.52f + audioMid * 0.42f + audioPulse * 1.35f;
  float rotDirWave = 0.72f + 0.55f * std::sin(nowSec * 0.21f);
  audioRotVel +=
      (rotImpulse * rotDirWave - audioRotVel) * (1.0f - std::exp(-6.0f * dt));
  audioRotAngle += audioRotVel * dt;

  audioRipplePhase +=
      (3.4f + audioBass * 4.8f + audioPulse * 6.2f) * dt * motionScale;

  audioStretchPhase +=
      (0.9f + audioMid * 2.6f + audioHigh * 2.0f + audioPulse * 3.2f) * dt;
  audioStretchAngle += (0.28f + audioMid * 0.85f) * dt;
  float targetStretch =
      (audioMid * 0.22f + audioBass * 0.12f + audioPulse * 0.20f) *
      (0.45f + 0.55f * std::sin(audioStretchPhase));
  audioStretchAmt +=
      (targetStretch - audioStretchAmt) * (1.0f - std::exp(-11.0f * dt));

  // Сглаженный поток фото + фаза переката закольцовывания
  currentPhotoFlowVel +=
      (targetPhotoFlowVel * motionScale - currentPhotoFlowVel) *
      (1.0f - std::exp(-6.5f * dt));
  if (std::fabs(currentPhotoFlowVel) < 0.0005f)
    currentPhotoFlowVel = 0.0f;
  photoFlowPos += currentPhotoFlowVel * dt * 0.85f;
  photoLoopPulse *= std::exp(-2.6f * dt);
  if (photoLoopPulse < 0.002f)
    photoLoopPulse = 0.0f;

  // Два радиальных кольца давления от пейджера («бзз-бзз»)
  if (pulseAmpA > 0.002f) {
    pulseRadA += dt * 1.18f;
    pulseAmpA *= std::exp(-2.85f * dt);
  } else {
    pulseAmpA = 0.0f;
  }
  if (pulseAmpB > 0.002f) {
    pulseRadB += dt * 1.18f;
    pulseAmpB *= std::exp(-2.85f * dt);
  } else {
    pulseAmpB = 0.0f;
  }

  float organicSpeed =
      (0.28f * std::sin(nowSec * 0.27f) + 0.14f * std::cos(nowSec * 0.63f)) *
      motionScale;

  // Затухание вихря
  swirlVelocity *= std::exp(-3.2f * dt);
  currentSwirl += swirlVelocity * dt;
  currentSwirl *= std::exp(-2.4f * dt);
  currentPageOffset +=
      (targetPageOffset - currentPageOffset) * (1.0f - std::exp(-2.2f * dt));

  flowTime += (organicSpeed + swirlVelocity * 0.35f +
               (audioBass * 0.95f + audioMid * 0.68f + audioPulse * 1.32f) *
                   motionScale) *
              dt;

  float smoothFast = 1.0f - std::exp(-7.0f * dt);
  float smoothSlow = 1.0f - std::exp(-3.0f * dt);
  float smoothMouse = 1.0f - std::exp(-2.6f * dt);
  float smoothScroll = 1.0f - std::exp(-2.2f * dt);

  currentDistortion += (targetDistortion - currentDistortion) * smoothFast;
  currentMouseX += (targetMouseX - currentMouseX) * smoothMouse;
  currentMouseY += (targetMouseY - currentMouseY) * smoothMouse;
  currentDarkMode += (targetDarkMode - currentDarkMode) * smoothSlow;
  currentScrollX += (targetScrollX - currentScrollX) * smoothScroll;
  currentScrollY += (targetScrollY - currentScrollY) * smoothScroll;

  float safeDt = dt > 0.008f ? dt : 0.008f;
  float vx = (targetMouseX - prevMouseX) / safeDt * 0.12f;
  float vy = (targetMouseY - prevMouseY) / safeDt * 0.12f;
  prevMouseX = targetMouseX;
  prevMouseY = targetMouseY;

  float velDecay = std::exp(-6.5f * dt);
  mouseVelX = mouseVelX * velDecay + vx * (1.0f - velDecay);
  mouseVelY = mouseVelY * velDecay + vy * (1.0f - velDecay);

  for (int i = 0; i < 4; i++) {
    for (int c = 0; c < 3; c++) {
      currentPalette[i][c] +=
          (targetPalette[i][c] - currentPalette[i][c]) * smoothSlow;
    }
  }

  glBindBuffer(GL_ARRAY_BUFFER, quadVbo);
  glEnableVertexAttribArray(0);
  glVertexAttribPointer(0, 2, GL_FLOAT, GL_FALSE, 0, 0);

  // --- PASS 1: Рисуем цветовые пятна в fbo[0] ---
  glBindFramebuffer(GL_FRAMEBUFFER, fbo[0]);
  glViewport(0, 0, FBO_SIZE, FBO_SIZE);
  glUseProgram(baseProg);
  glUniform1f(uBase.flow, flowTime);
  glUniform1f(uBase.time, nowSec * motionScale);
  glUniform1f(uBase.seed, sceneSeed);
  glUniform1f(uBase.huePhase, huePhase);
  glUniform1f(uBase.darkMode, currentDarkMode);
  glUniform1f(uBase.audioBass, audioBass);
  glUniform1f(uBase.audioMid, audioMid);
  glUniform1f(uBase.audioPulse, audioPulse);
  glUniform1f(uBase.audioRot, audioRotAngle);
  glUniform3fv(uBase.c0, 1, currentPalette[0]);
  glUniform3fv(uBase.c1, 1, currentPalette[1]);
  glUniform3fv(uBase.c2, 1, currentPalette[2]);
  glUniform3fv(uBase.c3, 1, currentPalette[3]);
  glDrawArrays(GL_TRIANGLE_STRIP, 0, 4);

  // --- PASS 2: 4 прохода Kawase Blur (Ping-Pong) ---
  glUseProgram(blurProg);
  glUniform2f(uBlur.texelSize, 1.0f / FBO_SIZE, 1.0f / FBO_SIZE);
  glUniform1i(uBlur.tex, 0);
  glActiveTexture(GL_TEXTURE0);

  const float offsets[4] = {0.5f, 1.5f, 2.5f, 3.5f};
  int srcIdx = 0;
  for (int i = 0; i < 4; i++) {
    int dstIdx = 1 - srcIdx;
    glBindFramebuffer(GL_FRAMEBUFFER, fbo[dstIdx]);
    glBindTexture(GL_TEXTURE_2D, fboTex[srcIdx]);
    glUniform1f(uBlur.offset, offsets[i]);
    glDrawArrays(GL_TRIANGLE_STRIP, 0, 4);
    srcIdx = dstIdx;
  }

  // --- PASS 3: Финальный экран с оптическими фигурами и реактивными волнами ---
  int width, height;
  emscripten_get_canvas_element_size("#bg-canvas", &width, &height);
  if (width <= 0 || height <= 0)
    return;
  glBindFramebuffer(GL_FRAMEBUFFER, 0);
  glViewport(0, 0, width, height);

  glUseProgram(finalProg);
  glBindTexture(GL_TEXTURE_2D, fboTex[srcIdx]);
  glUniform1i(uFinal.tex, 0);
  glUniform1f(uFinal.flow, flowTime);
  glUniform1f(uFinal.time, nowSec);
  glUniform2f(uFinal.res, static_cast<float>(width),
              static_cast<float>(height));
  glUniform2f(uFinal.mouse, currentMouseX, currentMouseY);
  glUniform2f(uFinal.mouseVel, mouseVelX, mouseVelY);
  glUniform2f(uFinal.scrollPos, currentScrollX, currentScrollY);
  glUniform1f(uFinal.distortion, currentDistortion);
  glUniform1f(uFinal.swirl, currentSwirl);
  glUniform1f(uFinal.darkMode, currentDarkMode);
  glUniform1f(uFinal.pageOffset, currentPageOffset);
  glUniform1f(uFinal.audioBass, audioBass);
  glUniform1f(uFinal.audioMid, audioMid);
  glUniform1f(uFinal.audioHigh, audioHigh);
  glUniform1f(uFinal.audioPulse, audioPulse);
  glUniform1f(uFinal.audioRot, audioRotAngle);
  glUniform2f(uFinal.audioStretch, audioStretchAmt, audioStretchAngle);
  glUniform1f(uFinal.audioRipplePhase, audioRipplePhase);
  glUniform1f(uFinal.photoFlowVel, currentPhotoFlowVel);
  glUniform1f(uFinal.photoFlowPos, photoFlowPos);
  glUniform1f(uFinal.photoLoopPulse, photoLoopPulse);
  glUniform2f(uFinal.pulseCenter, pulseCenterX, pulseCenterY);
  glUniform4f(uFinal.pulseWaves, pulseAmpA, pulseRadA, pulseAmpB, pulseRadB);
  glUniform1f(uFinal.reducedMotion, reducedMotionFlag);
  glDrawArrays(GL_TRIANGLE_STRIP, 0, 4);

  glfwSwapBuffers(window);
}

int main() {
  if (!glfwInit())
    return -1;
  glfwWindowHint(GLFW_CLIENT_API, GLFW_OPENGL_ES_API);
  glfwWindowHint(GLFW_CONTEXT_VERSION_MAJOR, 2);
  glfwWindowHint(GLFW_CONTEXT_VERSION_MINOR, 0);

  window = glfwCreateWindow(800, 600, "BG-engine", nullptr, nullptr);
  if (!window) {
    glfwTerminate();
    return -1;
  }
  glfwMakeContextCurrent(window);

  baseProg = createProgram(VERTEX_SHADER_SRC, BASE_BLOB_FRAG_SRC);
  blurProg = createProgram(VERTEX_SHADER_SRC, KAWASE_BLUR_FRAG_SRC);
  finalProg = createProgram(VERTEX_SHADER_SRC, WARP_FINAL_FRAG_SRC);

  uBase.flow = glGetUniformLocation(baseProg, "u_flow");
  uBase.time = glGetUniformLocation(baseProg, "u_time");
  uBase.seed = glGetUniformLocation(baseProg, "u_seed");
  sceneSeed = emscripten_random() * 100.0f;
  uBase.huePhase = glGetUniformLocation(baseProg, "u_huePhase");
  uBase.darkMode = glGetUniformLocation(baseProg, "u_darkMode");
  uBase.audioBass = glGetUniformLocation(baseProg, "u_audioBass");
  uBase.audioMid = glGetUniformLocation(baseProg, "u_audioMid");
  uBase.audioPulse = glGetUniformLocation(baseProg, "u_audioPulse");
  uBase.audioRot = glGetUniformLocation(baseProg, "u_audioRot");
  uBase.c0 = glGetUniformLocation(baseProg, "u_c0");
  uBase.c1 = glGetUniformLocation(baseProg, "u_c1");
  uBase.c2 = glGetUniformLocation(baseProg, "u_c2");
  uBase.c3 = glGetUniformLocation(baseProg, "u_c3");

  uBlur.tex = glGetUniformLocation(blurProg, "u_tex");
  uBlur.texelSize = glGetUniformLocation(blurProg, "u_texelSize");
  uBlur.offset = glGetUniformLocation(blurProg, "u_offset");

  uFinal.tex = glGetUniformLocation(finalProg, "u_tex");
  uFinal.flow = glGetUniformLocation(finalProg, "u_flow");
  uFinal.time = glGetUniformLocation(finalProg, "u_time");
  uFinal.res = glGetUniformLocation(finalProg, "u_resolution");
  uFinal.mouse = glGetUniformLocation(finalProg, "u_mouse");
  uFinal.mouseVel = glGetUniformLocation(finalProg, "u_mouseVel");
  uFinal.scrollPos = glGetUniformLocation(finalProg, "u_scrollPos");
  uFinal.distortion = glGetUniformLocation(finalProg, "u_distortion");
  uFinal.swirl = glGetUniformLocation(finalProg, "u_swirl");
  uFinal.darkMode = glGetUniformLocation(finalProg, "u_darkMode");
  uFinal.pageOffset = glGetUniformLocation(finalProg, "u_pageOffset");
  uFinal.audioBass = glGetUniformLocation(finalProg, "u_audioBass");
  uFinal.audioMid = glGetUniformLocation(finalProg, "u_audioMid");
  uFinal.audioHigh = glGetUniformLocation(finalProg, "u_audioHigh");
  uFinal.audioPulse = glGetUniformLocation(finalProg, "u_audioPulse");
  uFinal.audioRot = glGetUniformLocation(finalProg, "u_audioRot");
  uFinal.audioStretch = glGetUniformLocation(finalProg, "u_audioStretch");
  uFinal.audioRipplePhase = glGetUniformLocation(finalProg, "u_audioRipplePhase");
  uFinal.photoFlowVel = glGetUniformLocation(finalProg, "u_photoFlowVel");
  uFinal.photoFlowPos = glGetUniformLocation(finalProg, "u_photoFlowPos");
  uFinal.photoLoopPulse = glGetUniformLocation(finalProg, "u_photoLoopPulse");
  uFinal.pulseCenter = glGetUniformLocation(finalProg, "u_pulseCenter");
  uFinal.pulseWaves = glGetUniformLocation(finalProg, "u_pulseWaves");
  uFinal.reducedMotion = glGetUniformLocation(finalProg, "u_reducedMotion");

  GLfloat vertices[] = {-1.0f, -1.0f, 1.0f, -1.0f, -1.0f, 1.0f, 1.0f, 1.0f};
  glGenBuffers(1, &quadVbo);
  glBindBuffer(GL_ARRAY_BUFFER, quadVbo);
  glBufferData(GL_ARRAY_BUFFER, sizeof(vertices), vertices, GL_STATIC_DRAW);

  initFBOs();
  lastFrameMs = emscripten_get_now();
  emscripten_set_visibilitychange_callback(nullptr, EM_FALSE,
                                           onVisibilityChange);
  emscripten_set_main_loop(renderFrame, 0, 1);
  return 0;
}
