const menuButton = document.querySelector('.menu-toggle');
const nav = document.querySelector('#nav');

if (menuButton && nav) {
  menuButton.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    menuButton.setAttribute('aria-expanded', String(open));
  });

  nav.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      nav.classList.remove('open');
      menuButton.setAttribute('aria-expanded', 'false');
    });
  });
}

const year = document.querySelector('#year');
if (year) year.textContent = new Date().getFullYear();

const supabaseClient = window.supabase.createClient(
  'https://ilbcwxzxdzkeahhvnuql.supabase.co',
  'sb_publishable_kZWC53Z-MkgC-YhbpsFCUw_vOwj4ZrT'
);

const signupForm = document.querySelector('#signup-form');
const loginForm = document.querySelector('#login-form');
const authSwitch = document.querySelector('#auth-switch');
const authTitle = document.querySelector('#auth-title');
const switchText = document.querySelector('#auth-switch-text');
const authMessage = document.querySelector('#auth-message');
const payNowButton = document.getElementById('pay-now');

let loginMode = false;

function showMessage(message) {
  if (authMessage) authMessage.textContent = message;
}

if (authSwitch && signupForm && loginForm) {
  authSwitch.addEventListener('click', () => {
    loginMode = !loginMode;
    signupForm.hidden = loginMode;
    loginForm.hidden = !loginMode;

    if (authTitle) {
      authTitle.textContent = loginMode
        ? 'Student Login'
        : 'Student Registration';
    }

    if (switchText) {
      switchText.textContent = loginMode
        ? 'New student?'
        : 'Already registered?';
    }

    authSwitch.textContent = loginMode
      ? 'Create Account'
      : 'Login Here';

    showMessage('');
  });
}

if (signupForm) {
  signupForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    showMessage('Creating your account...');

    const fullName = document.querySelector('#student-name').value.trim();
    const email = document.querySelector('#student-email').value.trim();
    const password = document.querySelector('#student-password').value;

    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } }
      });

      if (error) throw error;

      if (data.session) {
        const { error: profileError } = await supabaseClient
          .from('profiles')
          .upsert({
            id: data.user.id,
            full_name: fullName,
            payment_status: 'pending'
          });

        if (profileError) throw profileError;
      }

      showMessage(
        'Account created. Please verify your email if asked. Payment of ₹49 is required for course access.'
      );
    } catch (error) {
      showMessage(error.message);
    }
  });
}

if (loginForm) {
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    showMessage('Checking login...');

    const email = document.querySelector('#login-email').value.trim();
    const password = document.querySelector('#login-password').value;

    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      const { data: profile, error: profileError } = await supabaseClient
        .from('profiles')
        .select('payment_status')
        .eq('id', data.user.id)
        .maybeSingle();

      if (profileError) throw profileError;

      if (!profile) {
        if (payNowButton) payNowButton.style.display = 'none';
        showMessage('Account found, but profile is not ready. Please contact the institute.');
      } else if (profile.payment_status === 'paid') {
        if (payNowButton) payNowButton.style.display = 'none';
        showMessage('Login successful. Payment verified. Your course access is active.');
      } else {
        if (payNowButton) {
          payNowButton.style.display = 'inline-block';
          payNowButton.disabled = false;
        }
        showMessage('Login successful, but ₹49 payment is pending. Please complete payment for course access.');
      }
    } catch (error) {
      showMessage(error.message);
    }
  });
}

if (payNowButton) {
  payNowButton.addEventListener('click', async () => {
    payNowButton.disabled = true;
    showMessage('Creating secure payment order...');

    try {
      const { data: order, error: orderError } =
        await supabaseClient.functions.invoke('verify-payment', {
          body: { action: 'create-order' }
        });

      if (orderError) throw orderError;
      if (!order?.order_id) {
        throw new Error(order?.error || 'Payment order could not be created.');
      }

      if (!window.Razorpay) {
        throw new Error('Razorpay Checkout could not be loaded. Please refresh the page.');
      }

      const options = {
        key: order.key_id,
        amount: order.amount,
        currency: order.currency,
        name: 'Vikash Maurya Classes',
        description: 'Student Registration Fee',
        order_id: order.order_id,

        handler: async function (response) {
          showMessage('Verifying your payment...');

          try {
            const { data, error } =
              await supabaseClient.functions.invoke('verify-payment', {
                body: {
                  action: 'verify-payment',
                  order_id: response.razorpay_order_id,
                  payment_id: response.razorpay_payment_id,
                  signature: response.razorpay_signature
                }
              });

            if (error) throw error;

            if (data?.success) {
              showMessage('Payment successful! Your course access is activated.');
              payNowButton.style.display = 'none';
            } else {
              showMessage(data?.error || 'Payment verification failed.');
              payNowButton.disabled = false;
            }
          } catch (error) {
            showMessage(error.message || 'Payment verification failed.');
            payNowButton.disabled = false;
          }
        },

        modal: {
          ondismiss: function () {
            showMessage('Payment cancelled. You can try again.');
            payNowButton.disabled = false;
          }
        },

        theme: { color: '#2563eb' }
      };

      const razorpay = new Razorpay(options);

      razorpay.on('payment.failed', function (response) {
        showMessage(response.error.description || 'Payment failed. Please try again.');
        payNowButton.disabled = false;
      });

      razorpay.open();

    } catch (error) {
      showMessage(error.message || 'Unable to start payment.');
      payNowButton.disabled = false;
    }
  });
}

const forgotPasswordButton = document.getElementById('forgot-password');

if (forgotPasswordButton) {
  forgotPasswordButton.addEventListener('click', async () => {
    const email = document.getElementById('login-email').value.trim();

    if (!email) {
      showMessage('Please enter your email address first.');
      return;
    }

    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
      redirectTo: 'https://trianglemathematics0001-boop.github.io/vikash-maurya-classes/'
    });

    if (error) {
      showMessage(error.message);
    } else {
      showMessage('Password reset link has been sent. Please check your email.');
    }
  });
}

supabaseClient.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') {
    const resetForm = document.getElementById('reset-password-form');

    if (resetForm) resetForm.hidden = false;
    if (signupForm) signupForm.hidden = true;
    if (loginForm) loginForm.hidden = true;

    if (authTitle) authTitle.textContent = 'Create New Password';

    showMessage('Please enter your new password.');
  }
});

const resetPasswordForm = document.getElementById('reset-password-form');

if (resetPasswordForm) {
  resetPasswordForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const newPassword = document.getElementById('new-password').value;
    const confirmPassword = document.getElementById('confirm-password').value;

    if (newPassword.length < 6) {
      showMessage('Password must be at least 6 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      showMessage('Passwords do not match.');
      return;
    }

    showMessage('Updating password...');

    try {
      const { error } = await supabaseClient.auth.updateUser({
        password: newPassword
      });

      if (error) throw error;

      resetPasswordForm.hidden = true;
      showMessage('Password updated successfully. Please login.');

      if (authTitle) authTitle.textContent = 'Student Login';
      if (loginForm) loginForm.hidden = false;
    } catch (error) {
      showMessage(error.message);
    }
  });
}
