
// Pagination variables
let currentPage = 1;
const rowsPerPage = 10;
let allHsn = [];
let filteredData = [];

// Initialize the page
document.addEventListener('DOMContentLoaded', function() {
  loadHsn();

  // Check if user is authenticated
  fetch('/api/user')
    .then(response => response.json())
    .then(data => {
      if (!data.authenticated) {
        window.location.href = '/';
      }
    })
    .catch(error => {
      console.error('Error:', error);
      window.location.href = '/';
    });

  // Form submission handler
  document.getElementById('hsnForm').addEventListener('submit', function(e) {
    e.preventDefault();
    saveHsn();
  });
});

// Load HSN from database
function loadHsn() {
  fetch('/api/hsn')
    .then(response => response.json())
    .then(data => {
      allHsn = data;
      filteredData = [...allHsn];
      displayHsn();
      setupPagination();
    })
    .catch(error => {
      console.error('Error loading HSN:', error);
      showAlert('Failed to load HSN codes', 'error');
    });
}

// Display HSN in the table with dynamic serial numbers
function displayHsn() {
  const tableBody = document.getElementById('hsnTableBody');
  const noResults = document.getElementById('noResults');

  if (filteredData.length === 0) {
    tableBody.innerHTML = '';
    noResults.style.display = 'block';
    return;
  }

  noResults.style.display = 'none';

  // Calculate start and end index for current page
  const startIndex = (currentPage - 1) * rowsPerPage;
  const endIndex = Math.min(startIndex + rowsPerPage, filteredData.length);

  let tableHTML = '';

  for (let i = startIndex; i < endIndex; i++) {
    const hsn = filteredData[i];
    // Calculate dynamic serial number based on current page and position
    const serialNumber = startIndex + (i - startIndex) + 1;

    tableHTML += `
<tr>
<td>${serialNumber}.</td>
<td>${hsn.description}</td>
<td>${hsn.gst_rate}%</td>
<td>${hsn.id}</td>
<td class="action-buttons">
<button class="action-btn btn-primary" onclick="editHsn(${hsn.id})">
<i class="fas fa-edit"></i>
</button>
<button class="action-btn btn-danger" onclick="deleteHsn(${hsn.id})">
<i class="fas fa-trash"></i>
</button>
</td>
</tr>
`;
  }

  tableBody.innerHTML = tableHTML;
}

// Setup pagination
function setupPagination() {
  const pagination = document.getElementById('pagination');
  const pageCount = Math.ceil(filteredData.length / rowsPerPage);

  if (pageCount <= 1) {
    pagination.innerHTML = '';
    return;
  }

  let paginationHTML = '';

  // Previous button
  paginationHTML += `<button ${currentPage === 1 ? 'disabled' : ''} onclick="changePage(${currentPage - 1})">Previous</button>`;

  // Page numbers
  for (let i = 1; i <= pageCount; i++) {
    paginationHTML += `<button class="${i === currentPage ? 'active' : ''}" onclick="changePage(${i})">${i}</button>`;
  }

  // Next button
  paginationHTML += `<button ${currentPage === pageCount ? 'disabled' : ''} onclick="changePage(${currentPage + 1})">Next</button>`;

  pagination.innerHTML = paginationHTML;
}

// Change page
function changePage(page) {
  currentPage = page;
  displayHsn();
  setupPagination();
}

// Search functionality
function searchHsn() {
  const hsnCode = document.getElementById('searchHsnCode').value.toLowerCase();
  const gstRate = document.getElementById('searchGstRate').value;
  const id = document.getElementById('searchId').value;

  filteredData = allHsn.filter(hsn => {
    return (
      (hsnCode === '' || hsn.description.toLowerCase().includes(hsnCode)) &&
        (gstRate === '' || hsn.gst_rate.toString().includes(gstRate)) &&
        (id === '' || hsn.id.toString().includes(id))
    );
  });

  currentPage = 1;
  displayHsn();
  setupPagination();
}

// Reset search
function resetSearch() {
  document.getElementById('searchForm').reset();
  filteredData = [...allHsn];
  currentPage = 1;
  displayHsn();
  setupPagination();
}

// Open add modal
function openAddModal() {
  document.getElementById('modalTitle').textContent = 'Add New HSN';
  document.getElementById('hsnForm').reset();
  document.getElementById('editId').value = '';
  document.getElementById('hsnModal').style.display = 'flex';
}

// Edit HSN
function editHsn(id) {
  fetch(`/api/hsn/${id}`)
    .then(response => response.json())
    .then(hsn => {
      document.getElementById('modalTitle').textContent = 'Edit HSN';
      document.getElementById('editId').value = hsn.id;
      document.getElementById('description').value = hsn.description;
      document.getElementById('gstRate').value = hsn.gst_rate;
      document.getElementById('id').value = hsn.id;
      document.getElementById('id').readOnly = true; // Make ID read-only when editing
      document.getElementById('hsnModal').style.display = 'flex';
    })
    .catch(error => {
      console.error('Error loading HSN:', error);
      showAlert('Failed to load HSN details', 'error');
    });
}

// Save HSN (add or update)
function saveHsn() {
  const editId = document.getElementById('editId').value;
  const hsnData = {
    description: document.getElementById('description').value,
    gst_rate: parseFloat(document.getElementById('gstRate').value),
    id: parseInt(document.getElementById('id').value)
  };

  const url = editId ? `/api/hsn/${editId}` : '/api/hsn';
  const method = editId ? 'PUT' : 'POST';

  fetch(url, {
    method: method,
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(hsnData)
  })
    .then(response => response.json())
    .then(data => {
      if (data.success) {
        closeModal();
        loadHsn();
        showAlert(`HSN ${editId ? 'updated' : 'added'} successfully`, 'success');
      } else {
        throw new Error(data.error);
      }
    })
    .catch(error => {
      console.error('Error saving HSN:', error);
      showAlert(`Failed to ${editId ? 'update' : 'add'} HSN: ${error.message}`, 'error');
    });
}

// Delete HSN
function deleteHsn(id) {
  if (confirm('Are you sure you want to delete this HSN?')) {
    fetch(`/api/hsn/${id}`, {
      method: 'DELETE'
    })
      .then(response => response.json())
      .then(data => {
        if (data.success) {
          loadHsn();
          showAlert('HSN deleted successfully', 'success');
        } else {
          throw new Error(data.error);
        }
      })
      .catch(error => {
        console.error('Error deleting HSN:', error);
        showAlert('Failed to delete HSN', 'error');
      });
  }
}

// Close modal
function closeModal() {
  document.getElementById('hsnModal').style.display = 'none';
  document.getElementById('id').readOnly = false; // Reset read-only state
}

// Export to Excel
function exportToExcel() {
  window.open('/api/hsn/export/excel', '_blank');
}

// Export to PDF
function exportToPDF() {
  window.open('/api/hsn/export/pdf', '_blank');
}

// Go back to dashboard
function goToDashboard() {
  window.location.href = '/dashboard';
}

// Show alert message
function showAlert(message, type) {
  const alert = document.getElementById('alertMessage');
  alert.textContent = message;
  alert.className = `alert alert-${type}`;
  alert.style.display = 'block';

  setTimeout(() => {
    alert.style.display = 'none';
  }, 5000);
}

// Logout function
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
