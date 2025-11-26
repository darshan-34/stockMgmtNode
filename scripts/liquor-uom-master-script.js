// Pagination variables
let currentPage = 1;
const rowsPerPage = 10;
let allUoms = [];
let filteredData = [];

// Initialize the page
document.addEventListener('DOMContentLoaded', function() {
  loadUoms();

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
  document.getElementById('uomForm').addEventListener('submit', function(e) {
    e.preventDefault();
    saveUom();
  });
});

// Load UOMs from database
function loadUoms() {
  fetch('/api/liquor-uoms')
    .then(response => response.json())
    .then(data => {
      allUoms = data;
      filteredData = [...allUoms];
      displayUoms();
      setupPagination();
    })
    .catch(error => {
      console.error('Error loading UOMs:', error);
      showAlert('Failed to load UOMs', 'error');
    });
}

// Display UOMs in the table with dynamic serial numbers
function displayUoms() {
  const tableBody = document.getElementById('uomsTableBody');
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
    const uom = filteredData[i];
    // Calculate dynamic serial number based on current page and position
    const serialNumber = startIndex + (i - startIndex) + 1;

    tableHTML += `
<tr>
<td>${serialNumber}.</td>
<td>${uom.capacity}</td>
<td>${uom.uom}</td>
<td>${uom.case_qty || 0}</td>
<td>${uom.id}</td>
<td class="action-buttons">
<button class="action-btn btn-primary" onclick="editUom(${uom.id})">
<i class="fas fa-edit"></i>
</button>
<button class="action-btn btn-danger" onclick="deleteUom(${uom.id})">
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
  displayUoms();
  setupPagination();
}

// Search functionality
function searchUoms() {
  const capacity = document.getElementById('searchCapacity').value;
  const uom = document.getElementById('searchUom').value.toLowerCase();
  const caseQty = document.getElementById('searchCaseQty').value;
  const id = document.getElementById('searchId').value;

  filteredData = allUoms.filter(uomItem => {
    return (
      (capacity === '' || uomItem.capacity.toString().includes(capacity)) &&
        (uom === '' || uomItem.uom.toLowerCase().includes(uom)) &&
        (caseQty === '' || (uomItem.case_qty && uomItem.case_qty.toString().includes(caseQty))) &&
        (id === '' || uomItem.id.toString().includes(id))
    );
  });

  currentPage = 1;
  displayUoms();
  setupPagination();
}

// Reset search
function resetSearch() {
  document.getElementById('searchForm').reset();
  filteredData = [...allUoms];
  currentPage = 1;
  displayUoms();
  setupPagination();
}

// Open add modal
function openAddModal() {
  document.getElementById('modalTitle').textContent = 'Add New UOM';
  document.getElementById('uomForm').reset();
  document.getElementById('editId').value = '';
  document.getElementById('caseQty').value = '0';
  document.getElementById('uomModal').style.display = 'flex';
}

// Edit UOM
function editUom(id) {
  fetch(`/api/liquor-uoms/${id}`)
    .then(response => response.json())
    .then(uom => {
      document.getElementById('modalTitle').textContent = 'Edit UOM';
      document.getElementById('editId').value = uom.id;
      document.getElementById('capacity').value = uom.capacity;
      document.getElementById('uom').value = uom.uom;
      document.getElementById('caseQty').value = uom.case_qty || 0;
      document.getElementById('id').value = uom.id;
      document.getElementById('id').readOnly = true; // Make ID read-only when editing
      document.getElementById('uomModal').style.display = 'flex';
    })
    .catch(error => {
      console.error('Error loading UOM:', error);
      showAlert('Failed to load UOM details', 'error');
    });
}

// Save UOM (add or update)
function saveUom() {
  const editId = document.getElementById('editId').value;
  const uomData = {
    capacity: parseInt(document.getElementById('capacity').value),
    uom: document.getElementById('uom').value,
    case_qty: parseInt(document.getElementById('caseQty').value) || 0,
    id: parseInt(document.getElementById('id').value)
  };

  const url = editId ? `/api/liquor-uoms/${editId}` : '/api/liquor-uoms';
  const method = editId ? 'PUT' : 'POST';

  fetch(url, {
    method: method,
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(uomData)
  })
    .then(response => response.json())
    .then(data => {
      if (data.success) {
        closeModal();
        loadUoms();
        showAlert(`UOM ${editId ? 'updated' : 'added'} successfully`, 'success');
      } else {
        throw new Error(data.error);
      }
    })
    .catch(error => {
      console.error('Error saving UOM:', error);
      showAlert(`Failed to ${editId ? 'update' : 'add'} UOM: ${error.message}`, 'error');
    });
}

// Delete UOM
function deleteUom(id) {
  if (confirm('Are you sure you want to delete this UOM?')) {
    fetch(`/api/liquor-uoms/${id}`, {
      method: 'DELETE'
    })
      .then(response => response.json())
      .then(data => {
        if (data.success) {
          loadUoms();
          showAlert('UOM deleted successfully', 'success');
        } else {
          throw new Error(data.error);
        }
      })
      .catch(error => {
        console.error('Error deleting UOM:', error);
        showAlert('Failed to delete UOM', 'error');
      });
  }
}

// Close modal
function closeModal() {
  document.getElementById('uomModal').style.display = 'none';
  document.getElementById('id').readOnly = false; // Reset read-only state
}

// Export to Excel
function exportToExcel() {
  window.open('/api/liquor-uoms/export/excel', '_blank');
}

// Export to PDF
function exportToPDF() {
  window.open('/api/liquor-uoms/export/pdf', '_blank');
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
