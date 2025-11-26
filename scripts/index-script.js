document.getElementById('loginForm').addEventListener('submit', function(e) {
  e.preventDefault();

  const ename = document.getElementById('ename').value; // Changed from username to ename
  const password = document.getElementById('password').value;

  fetch('/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ename, password }) // Changed to ename
  })
    .then(response => response.json())
    .then(data => {
      if (data.success) {
        window.location.href = '/dashboard';
      } else {
        showAlert(data.message || 'Invalid credentials!');
      }
    })
    .catch(error => {
      console.error('Error:', error);
      showAlert('An error occurred. Please try again.');
    });
});

function resetForm() {
  document.getElementById('loginForm').reset();
  hideAlert();
}

function showAlert(message) {
  const alert = document.getElementById('alertMessage');
  alert.textContent = message;
  alert.style.display = 'block';
}

function hideAlert() {
  document.getElementById('alertMessage').style.display = 'none';
}
