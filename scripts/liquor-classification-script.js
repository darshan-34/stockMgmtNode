// Pagination variables
let currentPage = 1;
const rowsPerPage = 10;
let allClassifications = [];
let filteredData = [];

// Initialize the page
document.addEventListener('DOMContentLoaded', function() {
  loadClassifications();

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
  document.getElementById('classificationForm').addEventListener('submit', function(e) {
    e.preventDefault();
    saveClassification();
  });
});

// Load classifications from database
function loadClassifications() {
  fetch('/api/liquor-classifications')
    .then(response => response.json())
    .then(data => {
      allClassifications = data;
      filteredData = [...allClassifications];
      displayClassifications();
      setupPagination();
    })
    .catch(error => {
      console.error('Error loading classifications:', error);
      showAlert('Failed to load classifications', 'error');
    });
}

// Display classifications in the table with dynamic serial numbers
function displayClassifications() {
  const tableBody = document.getElementById('classificationsTableBody');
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
    const classification = filteredData[i];
    // Calculate dynamic serial number based on current page and position
    const serialNumber = startIndex + (i - startIndex) + 1;

    tableHTML += `
<tr>
<td>${serialNumber}.</td>
<td>${classification.description}</td>
<td>${classification.id}</td>
<td class="action-buttons">
<button class="action-btn btn-primary" onclick="editClassification(${classification.id})">
<i class="fas fa-edit"></i>
</button>
<button class="action-btn btn-danger" onclick="deleteClassification(${classification.id})">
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
  displayClassifications();
  setupPagination();
}

// Search functionality
function searchClassifications() {
  const description = document.getElementById('searchDescription').value.toLowerCase();
  const id = document.getElementById('searchId').value;

  filteredData = allClassifications.filter(classification => {
    return (
      (description === '' || classification.description.toLowerCase().includes(description)) &&
        (id === '' || classification.id.toString().includes(id))
    );
  });

  currentPage = 1;
  displayClassifications();
  setupPagination();
}

// Reset search
function resetSearch() {
  document.getElementById('searchForm').reset();
  filteredData = [...allClassifications];
  currentPage = 1;
  displayClassifications();
  setupPagination();
}

// Open add modal
function openAddModal() {
  document.getElementById('modalTitle').textContent = 'Add New Classification';
  document.getElementById('classificationForm').reset();
  document.getElementById('editId').value = '';
  document.getElementById('classificationModal').style.display = 'flex';
}

// Edit classification
function editClassification(id) {
  fetch(`/api/liquor-classifications/${id}`)
    .then(response => response.json())
    .then(classification => {
      document.getElementById('modalTitle').textContent = 'Edit Classification';
      document.getElementById('editId').value = classification.id;
      document.getElementById('description').value = classification.description;
      document.getElementById('id').value = classification.id;
      document.getElementById('id').readOnly = true; // Make ID read-only when editing
      document.getElementById('classificationModal').style.display = 'flex';
    })
    .catch(error => {
      console.error('Error loading classification:', error);
      showAlert('Failed to load classification details', 'error');
    });
}

// Save classification (add or update)
function saveClassification() {
  const editId = document.getElementById('editId').value;
  const classificationData = {
    description: document.getElementById('description').value,
    id: parseInt(document.getElementById('id').value)
  };

  const url = editId ? `/api/liquor-classifications/${editId}` : '/api/liquor-classifications';
  const method = editId ? 'PUT' : 'POST';

  fetch(url, {
    method: method,
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(classificationData)
  })
    .then(response => response.json())
    .then(data => {
      if (data.success) {
        closeModal();
        loadClassifications();
        showAlert(`Classification ${editId ? 'updated' : 'added'} successfully`, 'success');
      } else {
        throw new Error(data.error);
      }
    })
    .catch(error => {
      console.error('Error saving classification:', error);
      showAlert(`Failed to ${editId ? 'update' : 'add'} classification: ${error.message}`, 'error');
    });
}

// Delete classification
function deleteClassification(id) {
  if (confirm('Are you sure you want to delete this classification?')) {
    fetch(`/api/liquor-classifications/${id}`, {
      method: 'DELETE'
    })
      .then(response => response.json())
      .then(data => {
        if (data.success) {
          loadClassifications();
          showAlert('Classification deleted successfully', 'success');
        } else {
          throw new Error(data.error);
        }
      })
      .catch(error => {
        console.error('Error deleting classification:', error);
        showAlert('Failed to delete classification', 'error');
      });
  }
}

// Close modal
function closeModal() {
  document.getElementById('classificationModal').style.display = 'none';
  document.getElementById('id').readOnly = false; // Reset read-only state
}

// Export to Excel
function exportToExcel() {
  window.open('/api/liquor-classifications/export/excel', '_blank');
}

// Export to PDF
function exportToPDF() {
  window.open('/api/liquor-classifications/export/pdf', '_blank');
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
