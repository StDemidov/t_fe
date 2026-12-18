import { useEffect, useRef, useState, useCallback } from 'react';
import { useDispatch } from 'react-redux';
import QRCode from 'qrcode';
import { FaSpinner } from 'react-icons/fa';
import { animated, useTransition } from 'react-spring';

import {
  login,
  verify2fa,
  loginByRecoveryCode,
} from '../../redux/slices/authSlice';

import styles from './LoginPage.module.css';
import { hostName } from '../../utils/host';

// ─── Phone mask ───────────────────────────────────────────────────────────────
// Single real <input> whose value IS the formatted string.
// We store only raw digits (up to 10) and format them into "(NNN) NNN-NN-NN".
// The cursor is always pinned to the end of the last real digit.

/** Format up to 10 digits → "(916) 666-94-45" style */
const formatPhone = (digits) => {
  const d = digits;
  let out = '';
  if (d.length === 0) return '';
  out += '(' + d.slice(0, 3);
  if (d.length > 3) out += ') ' + d.slice(3, 6);
  if (d.length > 6) out += '-' + d.slice(6, 8);
  if (d.length > 8) out += '-' + d.slice(8, 10);
  return out;
};

/** Cursor position in the formatted string after the last digit */
const cursorPos = (digits) => formatPhone(digits).length;

const buildServerPhone = (digits) => '8' + digits;

/** Текст ошибки из ответа сервера, если он есть; иначе fallback. */
const serverErrorText = (result, fallback) =>
  typeof result.payload === 'string' && result.payload ? result.payload : fallback;

// ─── Icons ───────────────────────────────────────────────────────────────────
const EyeOpen = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
const EyeClosed = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94" />
    <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

// ─── Stages ──────────────────────────────────────────────────────────────────
const STAGE = {
  CREDENTIALS: 'credentials',
  QR: 'qr',
  OTP: 'otp',
  RECOVERY: 'recovery',
};

// ─── Component ───────────────────────────────────────────────────────────────
const LoginPage = () => {
  const dispatch = useDispatch();
  const [stage, setStage] = useState(STAGE.CREDENTIALS);

  // credentials
  const [phoneDigits, setPhoneDigits] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  // Тексты ошибок: приоритет у сообщения от сервера, иначе общий текст.
  const [credError, setCredError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const phoneInputRef = useRef(null);

  // 2FA
  const [tempToken, setTempToken] = useState(null);
  const [qrUri, setQrUri] = useState(null);

  // OTP
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [otpError, setOtpError] = useState('');
  const [otpShakeKey, setOtpShakeKey] = useState(0);
  const otpRefs = useRef([]);

  // Recovery
  const [recoveryCode, setRecoveryCode] = useState('');
  const [recoveryError, setRecoveryError] = useState('');
  const [recoveryShakeKey, setRecoveryShakeKey] = useState(0);
  const recoveryInputRef = useRef(null);

  const [loading, setLoading] = useState(false);

  const triggerShake = useCallback((setter) => setter((k) => k + 1), []);

  // Плавная смена этапов: текущий уходит вверх с затуханием, следующий выплывает снизу.
  const stageTransitions = useTransition(stage, {
    from: { opacity: 0, transform: 'translateY(12px)' },
    enter: { opacity: 1, transform: 'translateY(0px)' },
    leave: { opacity: 0, transform: 'translateY(-12px)' },
    config: { tension: 280, friction: 26 },
    exitBeforeEnter: true,
  });

  // Рисуем QR в callback-ref: канвас монтируется только после анимации
  // перехода на этап QR, поэтому useEffect по stage мог сработать раньше
  // появления канваса в DOM.
  const drawQr = useCallback(
    (canvas) => {
      if (canvas && qrUri) {
        QRCode.toCanvas(
          canvas,
          qrUri,
          {
            width: 192,
            margin: 1,
            color: { dark: '#1a1523', light: '#ffffff' },
          },
          (err) => {
            if (err) console.error('QR error', err);
          }
        );
      }
    },
    [qrUri]
  );

  // ── Phone handlers ────────────────────────────────────────────────────────
  const handlePhoneChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '');
    const stripped =
      raw.startsWith('7') || raw.startsWith('8') ? raw.slice(1) : raw;
    const next = stripped.slice(0, 10);
    setPhoneDigits(next);
    // Pin cursor to end of last real digit immediately after state update
    requestAnimationFrame(() => {
      const inp = phoneInputRef.current;
      if (!inp) return;
      const pos = cursorPos(next);
      inp.setSelectionRange(pos, pos);
    });
  };

  // ── Credential submit ─────────────────────────────────────────────────────
  const handleCredentialsSubmit = async () => {
    if (loading) return;
    setCredError('');
    if (phoneDigits.length < 10 || !password) {
      setCredError('Введите номер телефона и пароль');
      triggerShake(setShakeKey);
      return;
    }
    setLoading(true);
    const result = await dispatch(
      login({
        phone: buildServerPhone(phoneDigits),
        password,
        url: `${hostName}/auth/login`,
      })
    );
    setLoading(false);
    if (login.fulfilled.match(result)) {
      const { temp_token, qr_uri } = result.payload;
      setTempToken(temp_token);
      if (qr_uri) {
        setQrUri(qr_uri);
        setStage(STAGE.QR);
      } else {
        setStage(STAGE.OTP);
      }
    } else {
      setCredError(serverErrorText(result, 'Неверный номер телефона или пароль'));
      triggerShake(setShakeKey);
    }
  };

  // ── OTP handlers ──────────────────────────────────────────────────────────
  const handleOtpChange = (index, value) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
    if (digit && index < 5) otpRefs.current[index + 1]?.focus();
  };
  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0)
      otpRefs.current[index - 1]?.focus();
    if (e.key === 'ArrowLeft' && index > 0) otpRefs.current[index - 1]?.focus();
    if (e.key === 'ArrowRight' && index < 5)
      otpRefs.current[index + 1]?.focus();
  };
  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, 6);
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((ch, i) => {
      next[i] = ch;
    });
    setOtpDigits(next);
    otpRefs.current[Math.min(pasted.length, 5)]?.focus();
  };
  const handleOtpSubmit = async () => {
    if (loading) return;
    const code = otpDigits.join('');
    if (code.length < 6) {
      setOtpError('Введите код из 6 цифр');
      triggerShake(setOtpShakeKey);
      return;
    }
    setOtpError('');
    setLoading(true);
    const result = await dispatch(
      verify2fa({ code, tempToken, url: `${hostName}/auth/verify_2fa` })
    );
    setLoading(false);
    if (verify2fa.rejected.match(result)) {
      setOtpError(serverErrorText(result, 'Неверный код. Попробуйте ещё раз'));
      triggerShake(setOtpShakeKey);
      setOtpDigits(['', '', '', '', '', '']);
      otpRefs.current[0]?.focus();
    }
  };

  // Автосабмит: все 6 цифр введены (вручную или вставкой) — отправляем без клика.
  useEffect(() => {
    if (
      stage === STAGE.OTP &&
      !loading &&
      otpDigits.every((digit) => digit !== '')
    ) {
      handleOtpSubmit();
    }
    // handleOtpSubmit пересоздаётся каждый рендер — зависимости только по данным.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otpDigits, stage, loading]);

  // ── Recovery submit ───────────────────────────────────────────────────────
  const handleRecoverySubmit = async () => {
    if (loading) return;
    if (!recoveryCode.trim()) {
      setRecoveryError('Введите код восстановления');
      triggerShake(setRecoveryShakeKey);
      return;
    }
    setRecoveryError('');
    setLoading(true);
    const result = await dispatch(
      loginByRecoveryCode({
        recoveryCode: recoveryCode.trim(),
        tempToken,
        url: `${hostName}/auth/login_by_recovery_code`,
      })
    );
    setLoading(false);
    if (loginByRecoveryCode.rejected.match(result)) {
      setRecoveryError(
        serverErrorText(result, 'Неверный код восстановления')
      );
      triggerShake(setRecoveryShakeKey);
    }
  };

  // Возврат к вводу телефона: сбрасываем состояние 2FA.
  const handleBackToCredentials = () => {
    setTempToken(null);
    setQrUri(null);
    setOtpDigits(['', '', '', '', '', '']);
    setOtpError('');
    setStage(STAGE.CREDENTIALS);
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <section className={styles.loginSection}>
      {stageTransitions((animStyle, currentStage) => (
        <animated.div style={animStyle} className={styles.stageBox}>
          {/* ── CREDENTIALS ── */}
          {currentStage === STAGE.CREDENTIALS && (
            <form
              className={styles.formMain}
              onSubmit={(e) => {
                e.preventDefault();
                handleCredentialsSubmit();
              }}
            >
              <p className={styles.formTitle}>Вход</p>
              <p className={styles.formSubtitle}>
                Введите номер телефона и пароль
              </p>

              <div
                key={shakeKey}
                className={[
                  styles.inputGroup,
                  credError ? styles.inputGroupError : '',
                  credError ? styles.shake : '',
                ].join(' ')}
              >
                {/* ── Phone row ── */}
                <div className={styles.inputRow}>
                  <span className={styles.phonePrefix}>+7</span>
                  <input
                    ref={phoneInputRef}
                    className={styles.phoneInput}
                    type="text"
                    inputMode="numeric"
                    autoComplete="tel"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    autoFocus
                    placeholder="(000) 000-00-00"
                    value={formatPhone(phoneDigits)}
                    onChange={handlePhoneChange}
                    onFocus={(e) => {
                      const pos = cursorPos(phoneDigits);
                      requestAnimationFrame(() =>
                        e.target.setSelectionRange(pos, pos)
                      );
                    }}
                    onClick={(e) => {
                      const pos = cursorPos(phoneDigits);
                      requestAnimationFrame(() =>
                        e.target.setSelectionRange(pos, pos)
                      );
                    }}
                    aria-label="Номер телефона"
                  />
                </div>

                {/* ── Password row ── */}
                <div className={styles.inputRow}>
                  <input
                    className={styles.visibleInput}
                    type={showPass ? 'text' : 'password'}
                    placeholder="Пароль"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className={styles.eyeButton}
                    onClick={() => setShowPass((v) => !v)}
                    tabIndex={-1}
                  >
                    {showPass ? <EyeClosed /> : <EyeOpen />}
                  </button>
                </div>
              </div>

              {credError && <p className={styles.errorMessage}>{credError}</p>}

              <button
                className={styles.submitButton}
                type="submit"
                disabled={loading}
              >
                {loading ? (
                  <FaSpinner className={styles.spinner} />
                ) : (
                  'Войти'
                )}
              </button>
            </form>
          )}

          {/* ── QR ── */}
          {currentStage === STAGE.QR && (
            <div className={styles.formMain}>
              <p className={styles.formTitle}>Двухфакторная аутентификация</p>
              <p className={styles.formSubtitle}>
                Отсканируйте QR-код в приложении-аутентификаторе (Google
                Authenticator, Яндекс Ключ и&nbsp;др.)
              </p>
              <div className={styles.qrWrapper}>
                <canvas ref={drawQr} className={styles.qrCanvas} />
              </div>
              <button
                className={styles.submitButton}
                onClick={() => setStage(STAGE.OTP)}
              >
                Я отсканировал QR-код
              </button>
              <button
                type="button"
                className={styles.ghostButton}
                onClick={handleBackToCredentials}
              >
                Вернуться к вводу номера
              </button>
            </div>
          )}

          {/* ── OTP ── */}
          {currentStage === STAGE.OTP && (
            <form
              className={styles.formMain}
              onSubmit={(e) => {
                e.preventDefault();
                handleOtpSubmit();
              }}
            >
              <p className={styles.formTitle}>Код подтверждения</p>
              <p className={styles.formSubtitle}>
                Введите 6-значный код из приложения-аутентификатора
              </p>

              <div
                key={otpShakeKey}
                className={[
                  styles.otpContainer,
                  otpError ? styles.shake : '',
                ].join(' ')}
                onPaste={handleOtpPaste}
              >
                {otpDigits.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => (otpRefs.current[i] = el)}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    autoFocus={i === 0}
                    autoComplete={i === 0 ? 'one-time-code' : 'off'}
                    className={[
                      styles.otpInput,
                      otpError ? styles.otpError : '',
                    ].join(' ')}
                    onChange={(e) => handleOtpChange(i, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(i, e)}
                  />
                ))}
              </div>

              {otpError && <p className={styles.errorMessage}>{otpError}</p>}

              <button
                className={styles.submitButton}
                type="submit"
                disabled={loading}
              >
                {loading ? (
                  <FaSpinner className={styles.spinner} />
                ) : (
                  'Подтвердить'
                )}
              </button>
              <button
                type="button"
                className={styles.ghostButton}
                onClick={() => {
                  setOtpError('');
                  setStage(STAGE.RECOVERY);
                }}
              >
                Проблемы с аутентификатором?
              </button>
              <button
                type="button"
                className={styles.ghostButton}
                onClick={handleBackToCredentials}
              >
                Изменить номер телефона
              </button>
            </form>
          )}

          {/* ── RECOVERY ── */}
          {currentStage === STAGE.RECOVERY && (
            <form
              className={styles.formMain}
              onSubmit={(e) => {
                e.preventDefault();
                handleRecoverySubmit();
              }}
            >
              <p className={styles.formTitle}>Код восстановления</p>
              <p className={styles.formSubtitle}>
                Введите резервный код, сохранённый при настройке аккаунта
              </p>

              <div
                key={recoveryShakeKey}
                className={recoveryError ? styles.shake : ''}
              >
                <input
                  ref={recoveryInputRef}
                  className={[
                    styles.recoveryInput,
                    recoveryError ? styles.inputError : '',
                  ].join(' ')}
                  type="text"
                  autoFocus
                  placeholder="xxxx-xxxx-xxxx"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                />
              </div>

              {recoveryError && (
                <p className={styles.errorMessage}>{recoveryError}</p>
              )}

              <button
                className={styles.submitButton}
                type="submit"
                disabled={loading}
              >
                {loading ? (
                  <FaSpinner className={styles.spinner} />
                ) : (
                  'Войти'
                )}
              </button>
              <button
                type="button"
                className={styles.ghostButton}
                onClick={() => {
                  setRecoveryError('');
                  setStage(STAGE.OTP);
                }}
              >
                Вернуться к коду из приложения
              </button>
            </form>
          )}
        </animated.div>
      ))}
    </section>
  );
};

export default LoginPage;
