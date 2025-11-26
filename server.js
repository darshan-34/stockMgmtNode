const express = require('express');
const { Pool } = require('pg');
const path = require('path');
const session = require('express-session');
const bcrypt = require('bcrypt');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');

const app = express();
const port = 3000;

// PostgreSQL connection configuration
const pool = new Pool({
  user: 'postgres',
  host: 'localhost',
  database: 'nanosec_liq2410',
  password: 'D@rsh@nD2050..',
  port: 5432,
});

// Middleware
app.use(express.json());

app.use('/js', express.static('scripts'));
app.use('/css', express.static('stylesheets'));
app.use(express.static('html-files'));

app.use(session({
  secret: 'your-secret-key',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false }
}));

// Serve login page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'html-files', 'index.html'));
});

// Login endpoint - UPDATED with crypt verification
app.post('/login', async (req, res) => {
  const { ename, password } = req.body;

  try {
    // First, get the user's stored hash
    const query = `
SELECT password, rights, ecode, bday, ename 
FROM nano_users 
WHERE UPPER(ename) = UPPER($1) 
AND UPPER(active) = 'Y'
`;

    const result = await pool.query(query, [ename]);

    if (result.rows.length > 0) {
      const user = result.rows[0];
      const storedHash = user.password;

      // Method 1: Use PostgreSQL's crypt() function to verify
      const verifyQuery = `
SELECT ($2 = crypt($1, $2)) as password_match
`;
      const verifyResult = await pool.query(verifyQuery, [password, storedHash]);

      if (verifyResult.rows[0].password_match) {
        // Store user in session
        req.session.user = user;
        req.session.isAuthenticated = true;

        res.json({ 
          success: true, 
          message: 'Login successful!',
          user: user
        });
      } else {
        res.json({ 
          success: false, 
          message: 'Invalid username or password!' 
        });
      }
    } else {
      res.json({ 
        success: false, 
        message: 'Invalid username or password!' 
      });
    }
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Database error occurred!' 
    });
  }
});

// Dashboard route (protected)
app.get('/dashboard', (req, res) => {
  if (!req.session.isAuthenticated) {
    return res.redirect('/');
  }

  res.sendFile(path.join(__dirname, 'html-files', 'dashboard.html'));
});

// Depot Master route (protected)
app.get('/depot-master', (req, res) => {
  if (!req.session.isAuthenticated) {
    return res.redirect('/');
  }

  res.sendFile(path.join(__dirname, 'html-files', 'depot-master.html'));
});

// API Routes for Depot Master

// Get all depots
app.get('/api/depots', async (req, res) => {
  try {
    const query = `
SELECT brand_name as depot_name, company_name as mobile_device_id, 
tenant_id as depot_id, status as active, counter_no as display_order 
FROM zzzz_mas_tenant 
ORDER BY tenant_id
`;
    const result = await pool.query(query);

    // Add dynamic serial numbers on the server side
    const depotsWithSerial = result.rows.map((depot, index) => ({
      serial: index + 1,
      ...depot
    }));

    res.json(depotsWithSerial);
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to fetch depots' });
  }
});

// Get single depot by depot_id
app.get('/api/depots/:depot_id', async (req, res) => {
  try {
    const query = `
SELECT brand_name as depot_name, company_name as mobile_device_id, 
tenant_id as depot_id, status as active, counter_no as display_order 
FROM zzzz_mas_tenant 
WHERE tenant_id = $1
`;
    const result = await pool.query(query, [req.params.depot_id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Depot not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to fetch depot' });
  }
});

// Add new depot
app.post('/api/depots', async (req, res) => {
  try {
    const { depot_name, mobile_device_id, depot_id, active, display_order } = req.body;

    // Check if depot_id already exists
    const checkDepotIdQuery = 'SELECT tenant_id FROM zzzz_mas_tenant WHERE tenant_id = $1';
    const checkDepotIdResult = await pool.query(checkDepotIdQuery, [depot_id]);

    if (checkDepotIdResult.rows.length > 0) {
      return res.status(400).json({ error: 'Depot ID already exists' });
    }

    // Check if depot_name already exists (case-insensitive)
    const checkDepotNameQuery = 'SELECT brand_name FROM zzzz_mas_tenant WHERE LOWER(brand_name) = LOWER($1)';
    const checkDepotNameResult = await pool.query(checkDepotNameQuery, [depot_name]);

    if (checkDepotNameResult.rows.length > 0) {
      return res.status(400).json({ error: 'Depot Name already exists' });
    }

    const query = `
INSERT INTO zzzz_mas_tenant (brand_name, company_name, tenant_id, status, counter_no)
VALUES ($1, $2, $3, $4, $5)
RETURNING brand_name as depot_name, company_name as mobile_device_id, 
tenant_id as depot_id, status as active, counter_no as display_order
`;

    const result = await pool.query(query, [
      depot_name, 
      mobile_device_id, 
      depot_id, 
      active || 'YES', 
      display_order || 1
    ]);

    res.json({ success: true, depot: result.rows[0] });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to add depot' });
  }
});

// Update depot
app.put('/api/depots/:depot_id', async (req, res) => {
  try {
    const { depot_name, mobile_device_id, active, display_order } = req.body;

    // Check if depot_name already exists for other depots (case-insensitive)
    const checkDepotNameQuery = 'SELECT brand_name FROM zzzz_mas_tenant WHERE LOWER(brand_name) = LOWER($1) AND tenant_id != $2';
    const checkDepotNameResult = await pool.query(checkDepotNameQuery, [depot_name, req.params.depot_id]);

    if (checkDepotNameResult.rows.length > 0) {
      return res.status(400).json({ error: 'Depot Name already exists' });
    }

    const query = `
UPDATE zzzz_mas_tenant 
SET brand_name = $1, company_name = $2, status = $3, counter_no = $4
WHERE tenant_id = $5
RETURNING brand_name as depot_name, company_name as mobile_device_id, 
tenant_id as depot_id, status as active, counter_no as display_order
`;

    const result = await pool.query(query, [
      depot_name, 
      mobile_device_id, 
      active, 
      display_order, 
      req.params.depot_id
    ]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Depot not found' });
    }

    res.json({ success: true, depot: result.rows[0] });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to update depot' });
  }
});

// Delete depot
app.delete('/api/depots/:depot_id', async (req, res) => {
  try {
    const query = `
DELETE FROM zzzz_mas_tenant 
WHERE tenant_id = $1 
RETURNING brand_name as depot_name, company_name as mobile_device_id, 
tenant_id as depot_id, status as active, counter_no as display_order
`;
    const result = await pool.query(query, [req.params.depot_id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Depot not found' });
    }

    res.json({ success: true, message: 'Depot deleted successfully' });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to delete depot' });
  }
});

// Export to Excel
app.get('/api/depots/export/excel', async (req, res) => {
  try {
    const query = `
SELECT brand_name as depot_name, company_name as mobile_device_id, 
tenant_id as depot_id, status as active, counter_no as display_order 
FROM zzzz_mas_tenant 
ORDER BY tenant_id
`;
    const result = await pool.query(query);

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Depots');

    // Add headers (using display names)
    worksheet.columns = [
      { header: 'SNO', key: 'serial', width: 10 },
      { header: 'DEPOT NAME', key: 'depot_name', width: 25 },
      { header: 'MOBILE DEVICE ID', key: 'mobile_device_id', width: 30 },
      { header: 'DEPOT-ID', key: 'depot_id', width: 15 },
      { header: 'ACTIVE', key: 'active', width: 10 },
      { header: 'DISPLAY ORDER', key: 'display_order', width: 15 }
    ];

    // Add data with serial numbers
    const dataWithSerial = result.rows.map((row, index) => ({
      serial: index + 1,
      ...row
    }));

    worksheet.addRows(dataWithSerial);

    // Style headers
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2C3E50' }
    };
    worksheet.getRow(1).font = { color: { argb: 'FFFFFFFF' }, bold: true };

    // Set response headers
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=depots.xlsx');

    // Write to response
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: 'Failed to export to Excel' });
  }
});

// Export to PDF
app.get('/api/depots/export/pdf', async (req, res) => {
  try {
    const query = `
SELECT brand_name as depot_name, company_name as mobile_device_id, 
tenant_id as depot_id, status as active, counter_no as display_order 
FROM zzzz_mas_tenant 
ORDER BY tenant_id
`;
    const result = await pool.query(query);

    const doc = new PDFDocument({ margin: 50 });

    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=depots.pdf');

    doc.pipe(res);

    // Add title
    doc.fontSize(20).text('DEPOT MASTER LIST', { align: 'center' });
    doc.moveDown();

    // Add date
    doc.fontSize(10).text(`Generated on: ${new Date().toLocaleDateString()}`, { align: 'center' });
    doc.moveDown(2);

    // Table setup
    const tableTop = 150;
    const rowHeight = 20;
    const colWidths = [40, 120, 130, 60, 50, 70];

    // Headers (using display names)
    doc.fontSize(10).font('Helvetica-Bold');
    let x = 50;
    doc.text('SNO', x, tableTop);
    x += colWidths[0];
    doc.text('DEPOT NAME', x, tableTop);
    x += colWidths[1];
    doc.text('MOBILE DEVICE ID', x, tableTop);
    x += colWidths[2];
    doc.text('DEPOT-ID', x, tableTop);
    x += colWidths[3];
    doc.text('ACTIVE', x, tableTop);
    x += colWidths[4];
    doc.text('DISPLAY ORDER', x, tableTop);

    // Add horizontal line
    doc.moveTo(50, tableTop + 15).lineTo(50 + colWidths.reduce((a, b) => a + b, 0), tableTop + 15).stroke();

    // Add rows
    doc.font('Helvetica');
    let y = tableTop + rowHeight;

    result.rows.forEach((row, index) => {
      if (y > 700) { // New page if needed
        doc.addPage();
        y = 100;

        // Add headers on new page
        doc.font('Helvetica-Bold');
        x = 50;
        doc.text('SNO', x, y);
        x += colWidths[0];
        doc.text('DEPOT NAME', x, y);
        x += colWidths[1];
        doc.text('MOBILE DEVICE ID', x, y);
        x += colWidths[2];
        doc.text('DEPOT-ID', x, y);
        x += colWidths[3];
        doc.text('ACTIVE', x, y);
        x += colWidths[4];
        doc.text('DISPLAY ORDER', x, y);

        doc.moveTo(50, y + 15).lineTo(50 + colWidths.reduce((a, b) => a + b, 0), y + 15).stroke();
        y += rowHeight;
      }

      doc.fontSize(8);
      x = 50;
      doc.text((index + 1).toString(), x, y);
      x += colWidths[0];
      doc.text(row.depot_name, x, y);
      x += colWidths[1];
      doc.text(row.mobile_device_id, x, y);
      x += colWidths[2];
      doc.text(row.depot_id.toString(), x, y);
      x += colWidths[3];
      doc.text(row.active, x, y);
      x += colWidths[4];
      doc.text(row.display_order.toString(), x, y);

      y += rowHeight;
    });

    doc.end();
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: 'Failed to export to PDF' });
  }
});

// Logout endpoint
app.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ success: false, message: 'Logout failed' });
    }
    res.json({ success: true, message: 'Logged out successfully' });
  });
});

// Check if user is authenticated
app.get('/api/user', (req, res) => {
  if (req.session.isAuthenticated) {
    res.json({ 
      authenticated: true, 
      user: req.session.user 
    });
  } else {
    res.json({ authenticated: false });
  }
});

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});

// Liquor Classification Routes

// Serve liquor classification page
app.get('/liquor-classification', (req, res) => {
  if (!req.session.isAuthenticated) {
    return res.redirect('/');
  }

  res.sendFile(path.join(__dirname, 'html-files', 'liquor-classification.html'));
});

// Get all liquor classifications
app.get('/api/liquor-classifications', async (req, res) => {
  try {
    const query = `
SELECT description, id 
FROM zzzz_mas_liquorclass 
ORDER BY id
`;
    const result = await pool.query(query);

    // Add dynamic serial numbers on the server side
    const classificationsWithSerial = result.rows.map((classification, index) => ({
      serial: index + 1,
      ...classification
    }));

    res.json(classificationsWithSerial);
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to fetch liquor classifications' });
  }
});

// Get single classification by id
app.get('/api/liquor-classifications/:id', async (req, res) => {
  try {
    const query = `
SELECT description, id 
FROM zzzz_mas_liquorclass 
WHERE id = $1
`;
    const result = await pool.query(query, [req.params.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Classification not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to fetch classification' });
  }
});

// Add new classification
app.post('/api/liquor-classifications', async (req, res) => {
  try {
    const { description, id } = req.body;

    // Check if id already exists
    const checkIdQuery = 'SELECT id FROM zzzz_mas_liquorclass WHERE id = $1';
    const checkIdResult = await pool.query(checkIdQuery, [id]);

    if (checkIdResult.rows.length > 0) {
      return res.status(400).json({ error: 'ID already exists' });
    }

    // Check if description already exists (case-insensitive)
    const checkDescriptionQuery = 'SELECT description FROM zzzz_mas_liquorclass WHERE LOWER(description) = LOWER($1)';
    const checkDescriptionResult = await pool.query(checkDescriptionQuery, [description]);

    if (checkDescriptionResult.rows.length > 0) {
      return res.status(400).json({ error: 'Description already exists' });
    }

    const query = `
INSERT INTO zzzz_mas_liquorclass (description, id)
VALUES ($1, $2)
RETURNING description, id
`;

    const result = await pool.query(query, [
      description, 
      id
    ]);

    res.json({ success: true, classification: result.rows[0] });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to add classification' });
  }
});

// Update classification
app.put('/api/liquor-classifications/:id', async (req, res) => {
  try {
    const { description } = req.body;

    // Check if description already exists for other classifications (case-insensitive)
    const checkDescriptionQuery = 'SELECT description FROM zzzz_mas_liquorclass WHERE LOWER(description) = LOWER($1) AND id != $2';
    const checkDescriptionResult = await pool.query(checkDescriptionQuery, [description, req.params.id]);

    if (checkDescriptionResult.rows.length > 0) {
      return res.status(400).json({ error: 'Description already exists' });
    }

    const query = `
UPDATE zzzz_mas_liquorclass 
SET description = $1
WHERE id = $2
RETURNING description, id
`;

    const result = await pool.query(query, [
      description, 
      req.params.id
    ]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Classification not found' });
    }

    res.json({ success: true, classification: result.rows[0] });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to update classification' });
  }
});

// Delete classification
app.delete('/api/liquor-classifications/:id', async (req, res) => {
  try {
    const query = `
DELETE FROM zzzz_mas_liquorclass 
WHERE id = $1 
RETURNING description, id
`;
    const result = await pool.query(query, [req.params.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Classification not found' });
    }

    res.json({ success: true, message: 'Classification deleted successfully' });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to delete classification' });
  }
});

// Export to Excel
app.get('/api/liquor-classifications/export/excel', async (req, res) => {
  try {
    const query = `
SELECT description, id 
FROM zzzz_mas_liquorclass 
ORDER BY id
`;
    const result = await pool.query(query);

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Liquor Classifications');

    // Add headers
    worksheet.columns = [
      { header: 'SNO', key: 'serial', width: 10 },
      { header: 'DESCRIPTION', key: 'description', width: 40 },
      { header: 'ID', key: 'id', width: 15 }
    ];

    // Add data with serial numbers
    const dataWithSerial = result.rows.map((row, index) => ({
      serial: index + 1,
      ...row
    }));

    worksheet.addRows(dataWithSerial);

    // Style headers
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2C3E50' }
    };
    worksheet.getRow(1).font = { color: { argb: 'FFFFFFFF' }, bold: true };

    // Set response headers
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=liquor_classifications.xlsx');

    // Write to response
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: 'Failed to export to Excel' });
  }
});

// Export to PDF
app.get('/api/liquor-classifications/export/pdf', async (req, res) => {
  try {
    const query = `
SELECT description, id 
FROM zzzz_mas_liquorclass 
ORDER BY id
`;
    const result = await pool.query(query);

    const doc = new PDFDocument({ margin: 50 });

    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=liquor_classifications.pdf');

    doc.pipe(res);

    // Add title
    doc.fontSize(20).text('LIQUOR CLASSIFICATION LIST', { align: 'center' });
    doc.moveDown();

    // Add date
    doc.fontSize(10).text(`Generated on: ${new Date().toLocaleDateString()}`, { align: 'center' });
    doc.moveDown(2);

    // Table setup
    const tableTop = 150;
    const rowHeight = 20;
    const colWidths = [40, 300, 80];

    // Headers
    doc.fontSize(10).font('Helvetica-Bold');
    let x = 50;
    doc.text('SNO', x, tableTop);
    x += colWidths[0];
    doc.text('DESCRIPTION', x, tableTop);
    x += colWidths[1];
    doc.text('ID', x, tableTop);

    // Add horizontal line
    doc.moveTo(50, tableTop + 15).lineTo(50 + colWidths.reduce((a, b) => a + b, 0), tableTop + 15).stroke();

    // Add rows
    doc.font('Helvetica');
    let y = tableTop + rowHeight;

    result.rows.forEach((row, index) => {
      if (y > 700) { // New page if needed
        doc.addPage();
        y = 100;

        // Add headers on new page
        doc.font('Helvetica-Bold');
        x = 50;
        doc.text('SNO', x, y);
        x += colWidths[0];
        doc.text('DESCRIPTION', x, y);
        x += colWidths[1];
        doc.text('ID', x, y);

        doc.moveTo(50, y + 15).lineTo(50 + colWidths.reduce((a, b) => a + b, 0), y + 15).stroke();
        y += rowHeight;
      }

      doc.fontSize(8);
      x = 50;
      doc.text((index + 1).toString(), x, y);
      x += colWidths[0];
      doc.text(row.description, x, y);
      x += colWidths[1];
      doc.text(row.id.toString(), x, y);

      y += rowHeight;
    });

    doc.end();
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: 'Failed to export to PDF' });
  }
});

// Liquor UOM Master Routes

// Serve liquor UOM master page
app.get('/liquor-uom-master', (req, res) => {
  if (!req.session.isAuthenticated) {
    return res.redirect('/');
  }

  res.sendFile(path.join(__dirname, 'html-files', 'liquor-uom-master.html'));
});

// Get all liquor UOMs
app.get('/api/liquor-uoms', async (req, res) => {
  try {
    const query = `
SELECT capacity, uom, id, case_qty 
FROM zzzz_mas_uom 
ORDER BY id
`;
    const result = await pool.query(query);

    // Add dynamic serial numbers on the server side
    const uomsWithSerial = result.rows.map((uom, index) => ({
      serial: index + 1,
      ...uom
    }));

    res.json(uomsWithSerial);
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to fetch liquor UOMs' });
  }
});

// Get single UOM by id
app.get('/api/liquor-uoms/:id', async (req, res) => {
  try {
    const query = `
SELECT capacity, uom, id, case_qty 
FROM zzzz_mas_uom 
WHERE id = $1
`;
    const result = await pool.query(query, [req.params.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'UOM not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to fetch UOM' });
  }
});

// Add new UOM
app.post('/api/liquor-uoms', async (req, res) => {
  try {
    const { capacity, uom, id, case_qty } = req.body;

    // Check if id already exists
    const checkIdQuery = 'SELECT id FROM zzzz_mas_uom WHERE id = $1';
    const checkIdResult = await pool.query(checkIdQuery, [id]);

    if (checkIdResult.rows.length > 0) {
      return res.status(400).json({ error: 'ID already exists' });
    }

    // Check if capacity and uom combination already exists
    const checkCapacityQuery = 'SELECT capacity, uom FROM zzzz_mas_uom WHERE capacity = $1 AND uom = $2';
    const checkCapacityResult = await pool.query(checkCapacityQuery, [capacity, uom]);

    if (checkCapacityResult.rows.length > 0) {
      return res.status(400).json({ error: 'Capacity and UOM combination already exists' });
    }

    const query = `
INSERT INTO zzzz_mas_uom (capacity, uom, id, case_qty)
VALUES ($1, $2, $3, $4)
RETURNING capacity, uom, id, case_qty
`;

    const result = await pool.query(query, [
      capacity, 
      uom,
      id,
      case_qty || 0  // Default to 0 if not provided
    ]);

    res.json({ success: true, uom: result.rows[0] });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to add UOM' });
  }
});

// Update UOM
app.put('/api/liquor-uoms/:id', async (req, res) => {
  try {
    const { capacity, uom, case_qty } = req.body;

    // Check if capacity and uom combination already exists for other UOMs
    const checkCapacityQuery = 'SELECT capacity, uom FROM zzzz_mas_uom WHERE capacity = $1 AND uom = $2 AND id != $3';
    const checkCapacityResult = await pool.query(checkCapacityQuery, [capacity, uom, req.params.id]);

    if (checkCapacityResult.rows.length > 0) {
      return res.status(400).json({ error: 'Capacity and UOM combination already exists' });
    }

    const query = `
UPDATE zzzz_mas_uom 
SET capacity = $1, uom = $2, case_qty = $3
WHERE id = $4
RETURNING capacity, uom, id, case_qty
`;

    const result = await pool.query(query, [
      capacity, 
      uom,
      case_qty || 0,  // Default to 0 if not provided
      req.params.id
    ]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'UOM not found' });
    }

    res.json({ success: true, uom: result.rows[0] });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to update UOM' });
  }
});

// Delete UOM
app.delete('/api/liquor-uoms/:id', async (req, res) => {
  try {
    const query = `
DELETE FROM zzzz_mas_uom 
WHERE id = $1 
RETURNING capacity, uom, id, case_qty
`;
    const result = await pool.query(query, [req.params.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'UOM not found' });
    }

    res.json({ success: true, message: 'UOM deleted successfully' });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to delete UOM' });
  }
});

// Export to Excel
app.get('/api/liquor-uoms/export/excel', async (req, res) => {
  try {
    const query = `
SELECT capacity, uom, id, case_qty 
FROM zzzz_mas_uom 
ORDER BY id
`;
    const result = await pool.query(query);

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Liquor UOMs');

    // Add headers
    worksheet.columns = [
      { header: 'SNO', key: 'serial', width: 10 },
      { header: 'CAPACITY', key: 'capacity', width: 20 },
      { header: 'UOM', key: 'uom', width: 15 },
      { header: 'CASE QTY', key: 'case_qty', width: 15 },
      { header: 'ID', key: 'id', width: 15 }
    ];

    // Add data with serial numbers
    const dataWithSerial = result.rows.map((row, index) => ({
      serial: index + 1,
      ...row
    }));

    worksheet.addRows(dataWithSerial);

    // Style headers
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2C3E50' }
    };
    worksheet.getRow(1).font = { color: { argb: 'FFFFFFFF' }, bold: true };

    // Set response headers
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=liquor_uoms.xlsx');

    // Write to response
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: 'Failed to export to Excel' });
  }
});

// Export to PDF
app.get('/api/liquor-uoms/export/pdf', async (req, res) => {
  try {
    const query = `
SELECT capacity, uom, id, case_qty 
FROM zzzz_mas_uom 
ORDER BY id
`;
    const result = await pool.query(query);

    const doc = new PDFDocument({ margin: 50 });

    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=liquor_uoms.pdf');

    doc.pipe(res);

    // Add title
    doc.fontSize(20).text('LIQUOR UOM MASTER LIST', { align: 'center' });
    doc.moveDown();

    // Add date
    doc.fontSize(10).text(`Generated on: ${new Date().toLocaleDateString()}`, { align: 'center' });
    doc.moveDown(2);

    // Table setup
    const tableTop = 150;
    const rowHeight = 20;
    const colWidths = [40, 80, 60, 60, 60];

    // Headers
    doc.fontSize(10).font('Helvetica-Bold');
    let x = 50;
    doc.text('SNO', x, tableTop);
    x += colWidths[0];
    doc.text('CAPACITY', x, tableTop);
    x += colWidths[1];
    doc.text('UOM', x, tableTop);
    x += colWidths[2];
    doc.text('CASE QTY', x, tableTop);
    x += colWidths[3];
    doc.text('ID', x, tableTop);

    // Add horizontal line
    doc.moveTo(50, tableTop + 15).lineTo(50 + colWidths.reduce((a, b) => a + b, 0), tableTop + 15).stroke();

    // Add rows
    doc.font('Helvetica');
    let y = tableTop + rowHeight;

    result.rows.forEach((row, index) => {
      if (y > 700) { // New page if needed
        doc.addPage();
        y = 100;

        // Add headers on new page
        doc.font('Helvetica-Bold');
        x = 50;
        doc.text('SNO', x, y);
        x += colWidths[0];
        doc.text('CAPACITY', x, y);
        x += colWidths[1];
        doc.text('UOM', x, y);
        x += colWidths[2];
        doc.text('CASE QTY', x, y);
        x += colWidths[3];
        doc.text('ID', x, y);

        doc.moveTo(50, y + 15).lineTo(50 + colWidths.reduce((a, b) => a + b, 0), y + 15).stroke();
        y += rowHeight;
      }

      doc.fontSize(8);
      x = 50;
      doc.text((index + 1).toString(), x, y);
      x += colWidths[0];
      doc.text(row.capacity.toString(), x, y);
      x += colWidths[1];
      doc.text(row.uom, x, y);
      x += colWidths[2];
      doc.text(row.case_qty ? row.case_qty.toString() : '0', x, y);
      x += colWidths[3];
      doc.text(row.id.toString(), x, y);

      y += rowHeight;
    });

    doc.end();
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: 'Failed to export to PDF' });
  }
});

// HSN Master Routes

// Serve HSN master page
app.get('/hsn-master', (req, res) => {
  if (!req.session.isAuthenticated) {
    return res.redirect('/');
  }

  res.sendFile(path.join(__dirname, 'html-files', 'hsn-master.html'));
});

// Get all HSN codes
app.get('/api/hsn', async (req, res) => {
  try {
    const query = `
SELECT id, description, gst_rate 
FROM mas_hsn 
ORDER BY id
`;
    const result = await pool.query(query);

    // Add dynamic serial numbers on the server side
    const hsnWithSerial = result.rows.map((hsn, index) => ({
      serial: index + 1,
      ...hsn
    }));

    res.json(hsnWithSerial);
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to fetch HSN codes' });
  }
});

// Get single HSN by id
app.get('/api/hsn/:id', async (req, res) => {
  try {
    const query = `
SELECT id, description, gst_rate 
FROM mas_hsn 
WHERE id = $1
`;
    const result = await pool.query(query, [req.params.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'HSN not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to fetch HSN' });
  }
});

// Add new HSN
app.post('/api/hsn', async (req, res) => {
  try {
    const { description, gst_rate, id } = req.body;

    // Check if id already exists
    const checkIdQuery = 'SELECT id FROM mas_hsn WHERE id = $1';
    const checkIdResult = await pool.query(checkIdQuery, [id]);

    if (checkIdResult.rows.length > 0) {
      return res.status(400).json({ error: 'ID already exists' });
    }

    // Check if description already exists
    const checkDescriptionQuery = 'SELECT description FROM mas_hsn WHERE description = $1';
    const checkDescriptionResult = await pool.query(checkDescriptionQuery, [description]);

    if (checkDescriptionResult.rows.length > 0) {
      return res.status(400).json({ error: 'HSN Code already exists' });
    }

    const query = `
INSERT INTO mas_hsn (description, gst_rate, id, gst_id, entered_date, sys_user, sys_ip, sys_name, tran_key)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
RETURNING id, description, gst_rate
`;

    const result = await pool.query(query, [
      description, 
      gst_rate,
      id,
      100 + id, // Default gst_id
      new Date(), // entered_date
      500, // sys_user
      '192.168.1.250', // sys_ip
      'ADMIN', // sys_name
      require('crypto').randomUUID() // tran_key
    ]);

    res.json({ success: true, hsn: result.rows[0] });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to add HSN' });
  }
});

// Update HSN
app.put('/api/hsn/:id', async (req, res) => {
  try {
    const { description, gst_rate } = req.body;

    // Check if description already exists for other HSNs
    const checkDescriptionQuery = 'SELECT description FROM mas_hsn WHERE description = $1 AND id != $2';
    const checkDescriptionResult = await pool.query(checkDescriptionQuery, [description, req.params.id]);

    if (checkDescriptionResult.rows.length > 0) {
      return res.status(400).json({ error: 'HSN Code already exists' });
    }

    const query = `
UPDATE mas_hsn 
SET description = $1, gst_rate = $2
WHERE id = $3
RETURNING id, description, gst_rate
`;

    const result = await pool.query(query, [
      description, 
      gst_rate,
      req.params.id
    ]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'HSN not found' });
    }

    res.json({ success: true, hsn: result.rows[0] });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to update HSN' });
  }
});

// Delete HSN
app.delete('/api/hsn/:id', async (req, res) => {
  try {
    const query = `
DELETE FROM mas_hsn 
WHERE id = $1 
RETURNING id, description, gst_rate
`;
    const result = await pool.query(query, [req.params.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'HSN not found' });
    }

    res.json({ success: true, message: 'HSN deleted successfully' });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({ error: 'Failed to delete HSN' });
  }
});

// Export to Excel
app.get('/api/hsn/export/excel', async (req, res) => {
  try {
    const query = `
SELECT id, description, gst_rate 
FROM mas_hsn 
ORDER BY id
`;
    const result = await pool.query(query);

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('HSN Master');

    // Add headers
    worksheet.columns = [
      { header: 'SNO', key: 'serial', width: 10 },
      { header: 'HSN CODE', key: 'description', width: 25 },
      { header: 'GST %', key: 'gst_rate', width: 15 },
      { header: 'ID', key: 'id', width: 15 }
    ];

    // Add data with serial numbers
    const dataWithSerial = result.rows.map((row, index) => ({
      serial: index + 1,
      ...row
    }));

    worksheet.addRows(dataWithSerial);

    // Style headers
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2C3E50' }
    };
    worksheet.getRow(1).font = { color: { argb: 'FFFFFFFF' }, bold: true };

    // Set response headers
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=hsn_master.xlsx');

    // Write to response
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: 'Failed to export to Excel' });
  }
});

// Export to PDF
app.get('/api/hsn/export/pdf', async (req, res) => {
  try {
    const query = `
SELECT id, description, gst_rate 
FROM mas_hsn 
ORDER BY id
`;
    const result = await pool.query(query);

    const doc = new PDFDocument({ margin: 50 });

    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=hsn_master.pdf');

    doc.pipe(res);

    // Add title
    doc.fontSize(20).text('HSN MASTER LIST', { align: 'center' });
    doc.moveDown();

    // Add date
    doc.fontSize(10).text(`Generated on: ${new Date().toLocaleDateString()}`, { align: 'center' });
    doc.moveDown(2);

    // Table setup
    const tableTop = 150;
    const rowHeight = 20;
    const colWidths = [40, 150, 80, 60];

    // Headers
    doc.fontSize(10).font('Helvetica-Bold');
    let x = 50;
    doc.text('SNO', x, tableTop);
    x += colWidths[0];
    doc.text('HSN CODE', x, tableTop);
    x += colWidths[1];
    doc.text('GST %', x, tableTop);
    x += colWidths[2];
    doc.text('ID', x, tableTop);

    // Add horizontal line
    doc.moveTo(50, tableTop + 15).lineTo(50 + colWidths.reduce((a, b) => a + b, 0), tableTop + 15).stroke();

    // Add rows
    doc.font('Helvetica');
    let y = tableTop + rowHeight;

    result.rows.forEach((row, index) => {
      if (y > 700) { // New page if needed
        doc.addPage();
        y = 100;

        // Add headers on new page
        doc.font('Helvetica-Bold');
        x = 50;
        doc.text('SNO', x, y);
        x += colWidths[0];
        doc.text('HSN CODE', x, y);
        x += colWidths[1];
        doc.text('GST %', x, y);
        x += colWidths[2];
        doc.text('ID', x, y);

        doc.moveTo(50, y + 15).lineTo(50 + colWidths.reduce((a, b) => a + b, 0), y + 15).stroke();
        y += rowHeight;
      }

      doc.fontSize(8);
      x = 50;
      doc.text((index + 1).toString(), x, y);
      x += colWidths[0];
      doc.text(row.description, x, y);
      x += colWidths[1];
      doc.text(row.gst_rate.toString() + '%', x, y);
      x += colWidths[2];
      doc.text(row.id.toString(), x, y);

      y += rowHeight;
    });

    doc.end();
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: 'Failed to export to PDF' });
  }
});
