// Check if user is authenticated
fetch('/api/user')
  .then(response => response.json())
  .then(data => {
    if (!data.authenticated) {
      window.location.href = '/';
    }
    else {
      document.getElementById('userDetails').innerHTML = `
        <p><strong>Username:</strong> ${data.user.username}</p>
        <p><strong>User ID:</strong> ${data.user.id || 'N/A'}</p>
        <p><strong>Login Time:</strong> ${new Date().toLocaleString()}</p>
      `;
    }
  })
  .catch(error => {
    console.error('Error:', error);
    window.location.href = '/';
  });

function logout() {
  fetch('/logout', { method: 'POST' })
    .then(response => response.json())
    .then(data => {
      if (data.success) {
        window.location.href = '/';
      }
    })
    .catch(error => {
      console.error('Error:', error);
      window.location.href = '/';
    });
}
