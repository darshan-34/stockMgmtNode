// Pagination variables
let currentPage = 1;
const rowsPerPage = 10;
let allDepots = [];
let filteredData = [];

// Initialize the page
document.addEventListener('DOMContentLoaded', function() {
  loadDepots();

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
  document.getElementById('depotForm').addEventListener('submit', function(e) {
    e.preventDefault();
    saveDepot();
  });
});

// Load depots from database
function loadDepots() {
  fetch('/api/depots')
    .then(response => response.json())
    .then(data => {
      allDepots = data;
      filteredData = [...allDepots];
      displayDepots();
      setupPagination();
    })
    .catch(error => {
      console.error('Error loading depots:', error);
      showAlert('Failed to load depots', 'error');
    });
}

// Display depots in the table with dynamic serial numbers
function displayDepots() {
  const tableBody = document.getElementById('depotsTableBody');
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
    const depot = filteredData[i];
    // Calculate dynamic serial number based on current page and position
    const serialNumber = startIndex + (i - startIndex) + 1;

    tableHTML += `
<tr>
<td>${serialNumber}</td>
<td>${depot.depot_name}</td>
<td>${depot.mobile_device_id}</td>
<td>${depot.depot_id}</td>
<td><span class="active-status ${depot.active === 'YES' ? 'active-yes' : 'active-no'}">${depot.active}</span></td>
<td>${depot.display_order}</td>
<td class="action-buttons">
<button class="action-btn btn-primary" onclick="editDepot(${depot.depot_id})">
<i class="fas fa-edit"></i>
</button>
<button class="action-btn btn-danger" onclick="deleteDepot(${depot.depot_id})">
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
  displayDepots();
  setupPagination();
}

// Search functionality
function searchDepots() {
  const depotName = document.getElementById('searchDepotName').value.toLowerCase();
  const deviceId = document.getElementById('searchDeviceId').value.toLowerCase();
  const depotId = document.getElementById('searchDepotId').value;
  const displayOrder = document.getElementById('searchDisplayOrder').value;
  const active = document.getElementById('searchActive').value;

  filteredData = allDepots.filter(depot => {
    return (
      (depotName === '' || depot.depot_name.toLowerCase().includes(depotName)) &&
        (deviceId === '' || depot.mobile_device_id.toLowerCase().includes(deviceId)) &&
        (depotId === '' || depot.depot_id.toString().includes(depotId)) &&
        (displayOrder === '' || depot.display_order.toString().includes(displayOrder)) &&
        (active === '' || depot.active === active)
    );
  });

  currentPage = 1;
  displayDepots();
  setupPagination();
}

// Reset search
function resetSearch() {
  document.getElementById('searchForm').reset();
  filteredData = [...allDepots];
  currentPage = 1;
  displayDepots();
  setupPagination();
}

// Open add modal
function openAddModal() {
  document.getElementById('modalTitle').textContent = 'Add New Depot';
  document.getElementById('depotForm').reset();
  document.getElementById('editDepotId').value = '';
  document.getElementById('active').value = 'YES';
  document.getElementById('displayOrder').value = '1';
  document.getElementById('depotModal').style.display = 'flex';
}

// Edit depot
function editDepot(depotId) {
  fetch(`/api/depots/${depotId}`)
    .then(response => response.json())
    .then(depot => {
      document.getElementById('modalTitle').textContent = 'Edit Depot';
      document.getElementById('editDepotId').value = depot.depot_id;
      document.getElementById('depotName').value = depot.depot_name;
      document.getElementById('deviceId').value = depot.mobile_device_id;
      document.getElementById('depotId').value = depot.depot_id;
      document.getElementById('depotId').readOnly = true; // Make depot_id read-only when editing
      document.getElementById('active').value = depot.active;
      document.getElementById('displayOrder').value = depot.display_order;
      document.getElementById('depotModal').style.display = 'flex';
    })
    .catch(error => {
      console.error('Error loading depot:', error);
      showAlert('Failed to load depot details', 'error');
    });
}

// Save depot (add or update)
function saveDepot() {
  const editDepotId = document.getElementById('editDepotId').value;
  const depotData = {
    depot_name: document.getElementById('depotName').value,
    mobile_device_id: document.getElementById('deviceId').value,
    depot_id: parseInt(document.getElementById('depotId').value),
    active: document.getElementById('active').value,
    display_order: parseInt(document.getElementById('displayOrder').value)
  };

  const url = editDepotId ? `/api/depots/${editDepotId}` : '/api/depots';
  const method = editDepotId ? 'PUT' : 'POST';

  fetch(url, {
    method: method,
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(depotData)
  })
    .then(response => response.json())
    .then(data => {
      if (data.success) {
        closeModal();
        loadDepots();
        showAlert(`Depot ${editDepotId ? 'updated' : 'added'} successfully`, 'success');
      } else {
        throw new Error(data.error);
      }
    })
    .catch(error => {
      console.error('Error saving depot:', error);
      showAlert(`Failed to ${editDepotId ? 'update' : 'add'} depot: ${error.message}`, 'error');
    });
}

// Delete depot
function deleteDepot(depotId) {
  if (confirm('Are you sure you want to delete this depot?')) {
    fetch(`/api/depots/${depotId}`, {
      method: 'DELETE'
    })
      .then(response => response.json())
      .then(data => {
        if (data.success) {
          loadDepots();
          showAlert('Depot deleted successfully', 'success');
        } else {
          throw new Error(data.error);
        }
      })
      .catch(error => {
        console.error('Error deleting depot:', error);
        showAlert('Failed to delete depot', 'error');
      });
  }
}

// Close modal
function closeModal() {
  document.getElementById('depotModal').style.display = 'none';
  document.getElementById('depotId').readOnly = false; // Reset read-only state
}

// Export to Excel
function exportToExcel() {
  window.open('/api/depots/export/excel', '_blank');
}

// Export to PDF
function exportToPDF() {
  window.open('/api/depots/export/pdf', '_blank');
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
