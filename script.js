/**
 * ClientPro — Client Management System
 * Pure Vanilla JavaScript with LocalStorage persistence (no backend or build step required).
 *
 * Sections:
 *   1. Constants & Reusable Helpers
 *   2. Data Layer (LocalStorage & Sample Data)
 *   3. Business Rules & Validation
 *   4. UI State, Navigation, Modals & Toasts
 *   5. Rendering (Dashboard, Clients, Projects, Invoices, Modals)
 *   6. Forms & CRUD Actions
 *   7. Export, Backup & Restore
 *   8. Event Listeners & Initialization
 */

(function () {
  'use strict';

  /* ========================================================================
     1. Constants & Reusable Helpers
     ======================================================================== */

  var STORAGE_KEY = 'clientpro_data_v1';
  var THEME_KEY = 'clientpro_theme';
  var PAGE_SIZE = 10;

  var CLIENT_STATUSES = ['Active', 'Inactive'];
  var PROJECT_STATUSES = ['Planning', 'In Progress', 'Completed'];

  var VIEW_META = {
    dashboard: {
      title: 'Dashboard',
      subtitle: 'Overview of your clients, project budgets, and invoicing health',
    },
    clients: {
      title: 'Clients',
      subtitle: 'Manage client profiles, contact details, and account statuses',
    },
    projects: {
      title: 'Projects',
      subtitle: 'Track project budgets, schedules, deadlines, and progress',
    },
    invoices: {
      title: 'Invoices',
      subtitle: 'Generate invoices, monitor payments, and print clean receipts',
    },
  };

  var ICONS = {
    clients:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>',
    projects:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>',
    revenue:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline><polyline points="17 6 23 6 23 12"></polyline></svg>',
    outstanding:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>',
    overdue:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
  };

  /**
   * Escape untrusted text before inserting into HTML to prevent XSS.
   */
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Format a numeric value as Bangladeshi Taka with thousands separators (e.g., "৳ 150,000").
   */
  function formatMoney(amount) {
    var num = Number(amount);
    if (!Number.isFinite(num)) {
      num = 0;
    }
    var isNegative = num < 0;
    var abs = Math.abs(num);
    var hasDecimals = Math.abs(abs - Math.round(abs)) > 0.001;
    var formatted = abs.toLocaleString('en-US', {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: hasDecimals ? 2 : 0,
    });
    return (isNegative ? '-৳ ' : '৳ ') + formatted;
  }

  /**
   * Convert a Date object to a local YYYY-MM-DD string (avoids UTC offset shifts).
   */
  function toISODate(date) {
    var d = date instanceof Date ? date : new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function getTodayISO(referenceToday) {
    return typeof referenceToday === 'string' && isValidISODate(referenceToday)
      ? referenceToday
      : toISODate(new Date());
  }

  function isValidISODate(str) {
    if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      return false;
    }
    var parts = str.split('-');
    var y = Number(parts[0]);
    var m = Number(parts[1]);
    var d = Number(parts[2]);
    var dt = new Date(y, m - 1, d);
    return (
      dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
    );
  }

  function parseLocalDate(isoStr) {
    var parts = String(isoStr).split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  /**
   * Add (or subtract) calendar days to a YYYY-MM-DD string.
   */
  function addDays(isoStr, days) {
    var dt = isValidISODate(isoStr) ? parseLocalDate(isoStr) : new Date();
    dt.setDate(dt.getDate() + Number(days || 0));
    return toISODate(dt);
  }

  /**
   * Format YYYY-MM-DD into a human-friendly short date (e.g., "23 Dec 2026").
   */
  function formatDate(isoStr) {
    if (!isValidISODate(isoStr)) {
      return '—';
    }
    var dt = parseLocalDate(isoStr);
    return dt.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  /**
   * Format today's full date for the top header.
   */
  function formatFullDate(date) {
    var dt = date instanceof Date ? date : new Date();
    return dt.toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }

  function generateId(prefix) {
    return (
      prefix +
      '_' +
      Date.now().toString(36) +
      '_' +
      Math.random().toString(36).slice(2, 7)
    );
  }

  /**
   * Reusable status badge HTML helper.
   */
  function renderBadge(label, variant) {
    var allowed = {
      green: 'badge-green',
      blue: 'badge-blue',
      grey: 'badge-grey',
      amber: 'badge-amber',
      red: 'badge-red',
    };
    var cls = allowed[variant] || 'badge-grey';
    return '<span class="badge ' + cls + '">' + escapeHtml(label) + '</span>';
  }

  function getClientStatusBadge(status) {
    return status === 'Active'
      ? renderBadge('Active', 'green')
      : renderBadge('Inactive', 'grey');
  }

  function getProjectStatusBadge(status, isLate) {
    var variant = 'grey';
    if (status === 'In Progress') variant = 'blue';
    if (status === 'Completed') variant = 'green';
    var html = '<div class="status-stack">' + renderBadge(status, variant);
    if (isLate) {
      html += renderBadge('Late', 'red');
    }
    html += '</div>';
    return html;
  }

  function getInvoiceStatusBadge(status, paidDate) {
    var variant = 'amber';
    if (status === 'Paid') variant = 'green';
    if (status === 'Overdue') variant = 'red';
    var html = '<div>' + renderBadge(status, variant);
    if (status === 'Paid' && paidDate) {
      html +=
        '<span class="status-paid-meta">Paid ' +
        escapeHtml(formatDate(paidDate)) +
        '</span>';
    }
    html += '</div>';
    return html;
  }

  /**
   * Reusable ascending / descending sorter for table arrays.
   */
  function sortItems(items, key, direction, getter) {
    var dir = direction === 'desc' ? -1 : 1;
    return items.slice().sort(function (a, b) {
      var valA = getter ? getter(a, key) : a[key];
      var valB = getter ? getter(b, key) : b[key];

      if (valA == null) valA = '';
      if (valB == null) valB = '';

      if (typeof valA === 'number' && typeof valB === 'number') {
        return (valA - valB) * dir;
      }

      return (
        String(valA).localeCompare(String(valB), undefined, {
          numeric: true,
          sensitivity: 'base',
        }) * dir
      );
    });
  }

  /**
   * Reusable paginator returning sliced items plus display metadata.
   */
  function paginateItems(items, page, pageSize) {
    var size = pageSize || PAGE_SIZE;
    var total = items.length;
    var totalPages = Math.max(1, Math.ceil(total / size));
    var currentPage = Math.min(Math.max(1, page || 1), totalPages);
    var startIndex = total === 0 ? 0 : (currentPage - 1) * size;
    var endIndex = Math.min(startIndex + size, total);
    return {
      items: items.slice(startIndex, endIndex),
      total: total,
      page: currentPage,
      totalPages: totalPages,
      start: total === 0 ? 0 : startIndex + 1,
      end: endIndex,
    };
  }

  /**
   * Escape a single CSV cell per RFC 4180 and neutralize formula injection.
   */
  function escapeCsvCell(value) {
    var str = String(value == null ? '' : value);
    if (/^[=+\-@\t\r]/.test(str) && !/^-\d+(\.\d+)?$/.test(str)) {
      str = "'" + str;
    }
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function buildCsv(headers, rows) {
    var lines = [headers.map(escapeCsvCell).join(',')];
    for (var i = 0; i < rows.length; i++) {
      lines.push(rows[i].map(escapeCsvCell).join(','));
    }
    return lines.join('\r\n');
  }

  /* ========================================================================
     2. Data Layer (LocalStorage & Sample Data)
     ======================================================================== */

  /**
   * Generate fresh sample data using dates relative to today so the app
   * always looks current (4 clients incl. 1 Inactive, 4 projects incl. 1 Late,
   * 4 invoices: 2 Paid, 2 Unpaid incl. 1 Overdue).
   */
  function createSampleData(referenceToday) {
    var today = getTodayISO(referenceToday);
    var clients = [
      {
        id: 'cli_padma',
        company: 'Padma Tech Solutions',
        contactPerson: 'Tanvir Ahmed',
        email: 'tanvir@padmatech.bd',
        phone: '01711223344',
        status: 'Active',
      },
      {
        id: 'cli_bengal',
        company: 'Bengal Creative Studio',
        contactPerson: 'Nusrat Jahan',
        email: 'nusrat@bengalcreative.com',
        phone: '01822334455',
        status: 'Active',
      },
      {
        id: 'cli_meghna',
        company: 'Meghna Logistics Ltd',
        contactPerson: 'Kamrul Hasan',
        email: 'kamrul@meghnalogistics.bd',
        phone: '01933445566',
        status: 'Active',
      },
      {
        id: 'cli_sylhet',
        company: 'Sylhet Agro Foods',
        contactPerson: 'Farhana Akter',
        email: 'farhana@sylhetagro.bd',
        phone: '01644556677',
        status: 'Inactive',
      },
    ];

    var projects = [
      {
        id: 'prj_ecom',
        title: 'E-Commerce Platform Redesign',
        clientId: 'cli_padma',
        budget: 350000,
        status: 'In Progress',
        startDate: addDays(today, -40),
        deadline: addDays(today, -5), // Past deadline and not Completed -> Late
      },
      {
        id: 'prj_brand',
        title: 'Brand Identity & Guidelines',
        clientId: 'cli_bengal',
        budget: 120000,
        status: 'Completed',
        startDate: addDays(today, -35),
        deadline: addDays(today, -10), // Completed -> Not Late
      },
      {
        id: 'prj_fleet',
        title: 'Fleet Tracking Portal',
        clientId: 'cli_meghna',
        budget: 500000,
        status: 'In Progress',
        startDate: addDays(today, -10),
        deadline: addDays(today, 45),
      },
      {
        id: 'prj_corp',
        title: 'Corporate Website Refresh',
        clientId: 'cli_padma',
        budget: 90000,
        status: 'Planning',
        startDate: addDays(today, 2),
        deadline: addDays(today, 30),
      },
    ];

    var invoices = [
      {
        id: 'inv_1001',
        invoiceNo: 'INV-1001',
        projectId: 'prj_brand',
        amount: 120000,
        issueDate: addDays(today, -32),
        dueDate: addDays(today, -18),
        paid: true,
        paidDate: addDays(today, -19),
      },
      {
        id: 'inv_1002',
        invoiceNo: 'INV-1002',
        projectId: 'prj_ecom',
        amount: 150000,
        issueDate: addDays(today, -28),
        dueDate: addDays(today, -14),
        paid: true,
        paidDate: addDays(today, -12),
      },
      {
        id: 'inv_1003',
        invoiceNo: 'INV-1003',
        projectId: 'prj_ecom',
        amount: 100000,
        issueDate: addDays(today, -20),
        dueDate: addDays(today, -6), // Unpaid & due date before today -> Overdue
        paid: false,
        paidDate: null,
      },
      {
        id: 'inv_1004',
        invoiceNo: 'INV-1004',
        projectId: 'prj_fleet',
        amount: 200000,
        issueDate: addDays(today, -2),
        dueDate: addDays(today, 12), // Unpaid & due in future -> Unpaid
        paid: false,
        paidDate: null,
      },
    ];

    return {
      clients: clients,
      projects: projects,
      invoices: invoices,
      nextInvoiceSeq: 1005,
    };
  }

  function loadData() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        var seed = createSampleData();
        saveData(seed);
        return seed;
      }
      var parsed = JSON.parse(raw);
      var check = validateBackupData(parsed);
      if (!check.valid) {
        var fallback = createSampleData();
        saveData(fallback);
        return fallback;
      }
      return {
        clients: parsed.clients,
        projects: parsed.projects,
        invoices: parsed.invoices,
        nextInvoiceSeq: computeNextInvoiceSeq(
          parsed.invoices,
          parsed.nextInvoiceSeq
        ),
      };
    } catch (e) {
      return createSampleData();
    }
  }

  function saveData(data) {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          app: 'ClientPro',
          version: 1,
          clients: data.clients,
          projects: data.projects,
          invoices: data.invoices,
          nextInvoiceSeq: data.nextInvoiceSeq,
        })
      );
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadTheme() {
    try {
      var saved = localStorage.getItem(THEME_KEY);
      return saved === 'dark' ? 'dark' : 'light';
    } catch (e) {
      return 'light';
    }
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(THEME_KEY, theme === 'dark' ? 'dark' : 'light');
    } catch (e) {
      // Ignore storage access errors.
    }
  }

  /* ========================================================================
     3. Business Rules & Validation
     ======================================================================== */

  /**
   * Invoice status rule:
   * - Paid: Once marked paid (records and displays the payment date).
   * - Overdue: Unpaid and the due date is strictly before today.
   * - Unpaid: Unpaid and due date is today or in the future.
   */
  function getInvoiceStatus(invoice, referenceToday) {
    if (invoice && invoice.paid) {
      return 'Paid';
    }
    var today = getTodayISO(referenceToday);
    if (invoice && isValidISODate(invoice.dueDate) && invoice.dueDate < today) {
      return 'Overdue';
    }
    return 'Unpaid';
  }

  /**
   * A project is considered Late when it is not Completed and its deadline
   * is strictly before today.
   */
  function isProjectLate(project, referenceToday) {
    if (!project || project.status === 'Completed') {
      return false;
    }
    var today = getTodayISO(referenceToday);
    return isValidISODate(project.deadline) && project.deadline < today;
  }

  /**
   * Compute the next sequential invoice number (INV-1001, INV-1002, ...).
   * Uses both existing invoice numbers and a stored counter so numbers are
   * never duplicated or typed manually.
   */
  function computeNextInvoiceSeq(invoices, storedSeq) {
    var maxNum = 1000;
    if (Array.isArray(invoices)) {
      for (var i = 0; i < invoices.length; i++) {
        var match = /^INV-(\d+)$/i.exec(String(invoices[i].invoiceNo || ''));
        if (match) {
          var n = Number(match[1]);
          if (n > maxNum) maxNum = n;
        }
      }
    }
    var minSeq = maxNum + 1;
    if (Number.isInteger(storedSeq) && storedSeq > minSeq) {
      return storedSeq;
    }
    return minSeq;
  }

  function formatInvoiceNumber(seq) {
    return 'INV-' + String(seq);
  }

  /**
   * Budget check helper: summarizes a project's budget, already invoiced total,
   * remaining balance, and optional over-budget delta for a proposed invoice.
   */
  function getProjectBillingSummary(project, invoices, proposedAmount) {
    var budget = Number(project ? project.budget : 0) || 0;
    var invoiced = 0;
    if (project && Array.isArray(invoices)) {
      for (var i = 0; i < invoices.length; i++) {
        if (invoices[i].projectId === project.id) {
          invoiced += Number(invoices[i].amount) || 0;
        }
      }
    }
    var remaining = budget - invoiced;
    var proposed = Number(proposedAmount) || 0;
    var projectedTotal = invoiced + (proposed > 0 ? proposed : 0);
    var overAmount = projectedTotal - budget;
    return {
      budget: budget,
      invoiced: invoiced,
      remaining: remaining,
      projectedTotal: projectedTotal,
      isOverBudget: proposed > 0 && projectedTotal > budget,
      overAmount: overAmount > 0 ? overAmount : 0,
      percent: budget > 0 ? Math.round((invoiced / budget) * 100) : invoiced > 0 ? 100 : 0,
    };
  }

  /**
   * Client financial summary: projects count, billed, paid, and outstanding.
   */
  function getClientSummary(clientId, projects, invoices) {
    var clientProjects = projects.filter(function (p) {
      return p.clientId === clientId;
    });
    var projectIds = {};
    for (var i = 0; i < clientProjects.length; i++) {
      projectIds[clientProjects[i].id] = true;
    }
    var billed = 0;
    var paid = 0;
    for (var j = 0; j < invoices.length; j++) {
      var inv = invoices[j];
      if (projectIds[inv.projectId]) {
        var amt = Number(inv.amount) || 0;
        billed += amt;
        if (inv.paid) {
          paid += amt;
        }
      }
    }
    return {
      projects: clientProjects,
      projectCount: clientProjects.length,
      billed: billed,
      paid: paid,
      outstanding: billed - paid,
    };
  }

  /**
   * Cascade delete count calculator:
   * - Deleting a client removes all of their projects and all invoices under those projects.
   * - Deleting a project removes all invoices linked to that project.
   */
  function getClientCascadeCounts(clientId, projects, invoices) {
    var projectIds = {};
    var projectCount = 0;
    for (var i = 0; i < projects.length; i++) {
      if (projects[i].clientId === clientId) {
        projectIds[projects[i].id] = true;
        projectCount++;
      }
    }
    var invoiceCount = 0;
    for (var j = 0; j < invoices.length; j++) {
      if (projectIds[invoices[j].projectId]) {
        invoiceCount++;
      }
    }
    return { projects: projectCount, invoices: invoiceCount };
  }

  function getProjectCascadeCounts(projectId, invoices) {
    var invoiceCount = 0;
    for (var i = 0; i < invoices.length; i++) {
      if (invoices[i].projectId === projectId) {
        invoiceCount++;
      }
    }
    return { invoices: invoiceCount };
  }

  function getDashboardMetrics(data, referenceToday) {
    var today = getTodayISO(referenceToday);
    var activeClients = 0;
    for (var i = 0; i < data.clients.length; i++) {
      if (data.clients[i].status === 'Active') activeClients++;
    }
    var activeProjects = 0;
    for (var j = 0; j < data.projects.length; j++) {
      if (data.projects[j].status !== 'Completed') activeProjects++;
    }
    var revenueReceived = 0;
    var outstanding = 0;
    var overdueCount = 0;
    for (var k = 0; k < data.invoices.length; k++) {
      var inv = data.invoices[k];
      var amt = Number(inv.amount) || 0;
      if (inv.paid) {
        revenueReceived += amt;
      } else {
        outstanding += amt;
        if (getInvoiceStatus(inv, today) === 'Overdue') {
          overdueCount++;
        }
      }
    }
    return {
      activeClients: activeClients,
      activeProjects: activeProjects,
      revenueReceived: revenueReceived,
      outstanding: outstanding,
      overdueInvoices: overdueCount,
    };
  }

  function validateClient(input, existingClients, editingId) {
    var errors = {};
    var company = String(input.company || '').trim();
    var contactPerson = String(input.contactPerson || '').trim();
    var email = String(input.email || '').trim();
    var phone = String(input.phone || '').trim();
    var status = String(input.status || '').trim();

    if (!company) {
      errors.company = 'Company name is required.';
    } else {
      var lower = company.toLowerCase();
      var duplicate = existingClients.some(function (c) {
        return c.id !== editingId && String(c.company).trim().toLowerCase() === lower;
      });
      if (duplicate) {
        errors.company = 'A client with this company name already exists.';
      }
    }

    if (!contactPerson) {
      errors.contactPerson = 'Contact person is required.';
    } else if (contactPerson.length < 3) {
      errors.contactPerson = 'Contact person must be at least 3 characters.';
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      errors.email = 'Please enter a valid email address.';
    }

    // Bangladeshi mobile number rule: exactly 11 digits starting with 01.
    if (phone && !/^01\d{9}$/.test(phone)) {
      errors.phone =
        'Phone must be an 11-digit Bangladeshi mobile number starting with 01.';
    }

    if (CLIENT_STATUSES.indexOf(status) === -1) {
      errors.status = 'Please choose a valid status.';
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors: errors,
      value: {
        company: company,
        contactPerson: contactPerson,
        email: email,
        phone: phone,
        status: status,
      },
    };
  }

  function validateProject(input, existingClients) {
    var errors = {};
    var title = String(input.title || '').trim();
    var clientId = String(input.clientId || '').trim();
    var budgetRaw = String(input.budget == null ? '' : input.budget).trim();
    var budget = Number(budgetRaw);
    var status = String(input.status || '').trim();
    var startDate = String(input.startDate || '').trim();
    var deadline = String(input.deadline || '').trim();

    if (!title) {
      errors.title = 'Project title is required.';
    }

    var clientExists = existingClients.some(function (c) {
      return c.id === clientId;
    });
    if (!clientId || !clientExists) {
      errors.clientId = 'Please select a client.';
    }

    if (budgetRaw === '' || !Number.isFinite(budget)) {
      errors.budget = 'Budget is required.';
    } else if (budget < 0) {
      errors.budget = 'Budget must be zero or more.';
    }

    if (PROJECT_STATUSES.indexOf(status) === -1) {
      errors.status = 'Please choose a valid status.';
    }

    if (!isValidISODate(startDate)) {
      errors.startDate = 'A valid start date is required.';
    }

    if (!isValidISODate(deadline)) {
      errors.deadline = 'A valid deadline is required.';
    } else if (isValidISODate(startDate) && deadline < startDate) {
      errors.deadline = 'Deadline cannot be earlier than the start date.';
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors: errors,
      value: {
        title: title,
        clientId: clientId,
        budget: budget,
        status: status,
        startDate: startDate,
        deadline: deadline,
      },
    };
  }

  function validateInvoice(input, existingProjects) {
    var errors = {};
    var projectId = String(input.projectId || '').trim();
    var amountRaw = String(input.amount == null ? '' : input.amount).trim();
    var amount = Number(amountRaw);
    var issueDate = String(input.issueDate || '').trim();
    var dueDate = String(input.dueDate || '').trim();

    var projectExists = existingProjects.some(function (p) {
      return p.id === projectId;
    });
    if (!projectId || !projectExists) {
      errors.projectId = 'Please select a project.';
    }

    if (amountRaw === '' || !Number.isFinite(amount)) {
      errors.amount = 'Amount is required.';
    } else if (amount <= 0) {
      errors.amount = 'Amount must be greater than zero.';
    }

    if (!isValidISODate(issueDate)) {
      errors.issueDate = 'A valid issue date is required.';
    }

    if (!isValidISODate(dueDate)) {
      errors.dueDate = 'A valid due date is required.';
    } else if (isValidISODate(issueDate) && dueDate < issueDate) {
      errors.dueDate = 'Due date cannot be earlier than the issue date.';
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors: errors,
      value: {
        projectId: projectId,
        amount: amount,
        issueDate: issueDate,
        dueDate: dueDate,
      },
    };
  }

  /**
   * Strict validator for imported backup JSON files before replacing live data.
   */
  function validateBackupData(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { valid: false, error: 'Backup file must contain a JSON object.' };
    }
    if (
      !Array.isArray(payload.clients) ||
      !Array.isArray(payload.projects) ||
      !Array.isArray(payload.invoices)
    ) {
      return {
        valid: false,
        error: 'Backup file must include clients, projects, and invoices arrays.',
      };
    }

    var clientIds = {};
    var companyNames = {};
    for (var i = 0; i < payload.clients.length; i++) {
      var c = payload.clients[i];
      if (!c || typeof c !== 'object') {
        return { valid: false, error: 'Invalid client entry at index ' + i + '.' };
      }
      if (typeof c.id !== 'string' || !c.id.trim() || clientIds[c.id]) {
        return { valid: false, error: 'Client has a missing or duplicate ID.' };
      }
      if (typeof c.company !== 'string' || !c.company.trim()) {
        return { valid: false, error: 'Client is missing a company name.' };
      }
      var compKey = c.company.trim().toLowerCase();
      if (companyNames[compKey]) {
        return {
          valid: false,
          error: 'Backup contains duplicate company name: ' + c.company,
        };
      }
      if (
        typeof c.contactPerson !== 'string' ||
        c.contactPerson.trim().length < 3
      ) {
        return {
          valid: false,
          error: 'Client "' + c.company + '" has an invalid contact person.',
        };
      }
      if (CLIENT_STATUSES.indexOf(c.status) === -1) {
        return {
          valid: false,
          error: 'Client "' + c.company + '" has an invalid status.',
        };
      }
      clientIds[c.id] = true;
      companyNames[compKey] = true;
    }

    var projectIds = {};
    for (var j = 0; j < payload.projects.length; j++) {
      var p = payload.projects[j];
      if (!p || typeof p !== 'object') {
        return { valid: false, error: 'Invalid project entry at index ' + j + '.' };
      }
      if (typeof p.id !== 'string' || !p.id.trim() || projectIds[p.id]) {
        return { valid: false, error: 'Project has a missing or duplicate ID.' };
      }
      if (typeof p.title !== 'string' || !p.title.trim()) {
        return { valid: false, error: 'Project is missing a title.' };
      }
      if (!clientIds[p.clientId]) {
        return {
          valid: false,
          error: 'Project "' + p.title + '" references a missing client.',
        };
      }
      if (typeof p.budget !== 'number' || !Number.isFinite(p.budget) || p.budget < 0) {
        return {
          valid: false,
          error: 'Project "' + p.title + '" has an invalid budget.',
        };
      }
      if (PROJECT_STATUSES.indexOf(p.status) === -1) {
        return {
          valid: false,
          error: 'Project "' + p.title + '" has an invalid status.',
        };
      }
      if (!isValidISODate(p.startDate) || !isValidISODate(p.deadline)) {
        return {
          valid: false,
          error: 'Project "' + p.title + '" has invalid dates.',
        };
      }
      projectIds[p.id] = true;
    }

    var invoiceIds = {};
    var invoiceNos = {};
    for (var k = 0; k < payload.invoices.length; k++) {
      var inv = payload.invoices[k];
      if (!inv || typeof inv !== 'object') {
        return { valid: false, error: 'Invalid invoice entry at index ' + k + '.' };
      }
      if (typeof inv.id !== 'string' || !inv.id.trim() || invoiceIds[inv.id]) {
        return { valid: false, error: 'Invoice has a missing or duplicate ID.' };
      }
      if (
        typeof inv.invoiceNo !== 'string' ||
        !inv.invoiceNo.trim() ||
        invoiceNos[inv.invoiceNo]
      ) {
        return {
          valid: false,
          error: 'Invoice has a missing or duplicate invoice number.',
        };
      }
      if (!projectIds[inv.projectId]) {
        return {
          valid: false,
          error: 'Invoice "' + inv.invoiceNo + '" references a missing project.',
        };
      }
      if (
        typeof inv.amount !== 'number' ||
        !Number.isFinite(inv.amount) ||
        inv.amount <= 0
      ) {
        return {
          valid: false,
          error: 'Invoice "' + inv.invoiceNo + '" has an invalid amount.',
        };
      }
      if (!isValidISODate(inv.issueDate) || !isValidISODate(inv.dueDate)) {
        return {
          valid: false,
          error: 'Invoice "' + inv.invoiceNo + '" has invalid dates.',
        };
      }
      if (typeof inv.paid !== 'boolean') {
        return {
          valid: false,
          error: 'Invoice "' + inv.invoiceNo + '" has an invalid paid flag.',
        };
      }
      invoiceIds[inv.id] = true;
      invoiceNos[inv.invoiceNo] = true;
    }

    return { valid: true };
  }

  /* ========================================================================
     4. UI State, Navigation, Modals & Toasts
     ======================================================================== */

  var state = {
    data: null,
    activeView: 'dashboard',
    theme: 'light',
    clients: { search: '', status: 'All', sortKey: 'company', sortDir: 'asc', page: 1 },
    projects: { search: '', status: 'All', sortKey: 'deadline', sortDir: 'asc', page: 1 },
    invoices: { search: '', status: 'All', sortKey: 'invoiceNo', sortDir: 'desc', page: 1 },
    modalOpener: null,
    activeModalId: null,
    confirmCallback: null,
  };

  function $(id) {
    return document.getElementById(id);
  }

  function showToast(message, type) {
    var container = $('toast-container');
    if (!container) return;
    var variant =
      type === 'error'
        ? 'toast-error'
        : type === 'warning'
        ? 'toast-warning'
        : 'toast-success';
    var toast = document.createElement('div');
    toast.className = 'toast ' + variant;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.innerHTML =
      '<span>' +
      escapeHtml(message) +
      '</span><button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button>';

    var removed = false;
    function dismiss() {
      if (removed) return;
      removed = true;
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }

    toast.querySelector('.toast-close').addEventListener('click', dismiss);
    container.appendChild(toast);
    setTimeout(dismiss, 3200);
  }

  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    var label = $('theme-toggle-label');
    if (label) {
      label.textContent = state.theme === 'dark' ? 'Light Mode' : 'Dark Mode';
    }
    var btn = $('theme-toggle-btn');
    if (btn) {
      btn.setAttribute(
        'aria-label',
        state.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
      );
    }
  }

  function openMobileSidebar() {
    var sidebar = $('sidebar');
    var overlay = $('sidebar-overlay');
    var menuBtn = $('mobile-menu-btn');
    if (sidebar) sidebar.classList.add('is-open');
    if (overlay) overlay.classList.add('is-open');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');
  }

  function closeMobileSidebar() {
    var sidebar = $('sidebar');
    var overlay = $('sidebar-overlay');
    var menuBtn = $('mobile-menu-btn');
    if (sidebar) sidebar.classList.remove('is-open');
    if (overlay) overlay.classList.remove('is-open');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
  }

  function navigateTo(view) {
    if (!VIEW_META[view]) return;
    state.activeView = view;

    var meta = VIEW_META[view];
    $('page-title').textContent = meta.title;
    $('page-subtitle').textContent = meta.subtitle;
    document.title = meta.title + ' — ClientPro';

    var sections = document.querySelectorAll('.page-section');
    for (var i = 0; i < sections.length; i++) {
      var isTarget = sections[i].id === 'view-' + view;
      sections[i].hidden = !isTarget;
      sections[i].classList.toggle('is-active', isTarget);
    }

    var navBtns = document.querySelectorAll('.sidebar-nav .nav-item');
    for (var j = 0; j < navBtns.length; j++) {
      var active = navBtns[j].getAttribute('data-nav') === view;
      navBtns[j].classList.toggle('is-active', active);
      if (active) {
        navBtns[j].setAttribute('aria-current', 'page');
      } else {
        navBtns[j].removeAttribute('aria-current');
      }
    }

    closeMobileSidebar();
    renderActiveView();
  }

  function openModal(modalId, openerEl, focusEl) {
    var modal = $(modalId);
    if (!modal) return;
    if (!state.activeModalId) {
      state.modalOpener = openerEl || document.activeElement;
    }
    // Keep track of nested confirm modal cleanly if opened over invoice modal.
    modal.hidden = false;
    state.activeModalId = modalId;
    document.body.style.overflow = 'hidden';

    setTimeout(function () {
      var target =
        focusEl ||
        modal.querySelector(
          'input:not([type="hidden"]):not(:disabled), select:not(:disabled), button:not(:disabled)'
        );
      if (target && typeof target.focus === 'function') {
        target.focus();
      }
    }, 10);
  }

  function closeModal(modalId) {
    var id = modalId || state.activeModalId;
    if (!id) return;
    var modal = $(id);
    if (modal) modal.hidden = true;

    // Check if another modal is still visible underneath (e.g., confirm over invoice form).
    var openModals = document.querySelectorAll('.modal-overlay:not([hidden])');
    if (openModals.length > 0) {
      state.activeModalId = openModals[openModals.length - 1].id;
      return;
    }

    state.activeModalId = null;
    state.confirmCallback = null;
    document.body.style.overflow = '';

    var opener = state.modalOpener;
    state.modalOpener = null;
    if (opener && typeof opener.focus === 'function' && document.contains(opener)) {
      opener.focus();
    }
  }

  function showConfirm(options) {
    $('confirm-modal-title').textContent = options.title || 'Confirm Action';
    $('confirm-modal-message').textContent = options.message || 'Are you sure?';
    var okBtn = $('confirm-ok-btn');
    okBtn.textContent = options.confirmLabel || 'Confirm';
    okBtn.className = 'btn ' + (options.confirmClass || 'btn-danger');
    state.confirmCallback = options.onConfirm || null;
    openModal('confirm-modal', options.opener || document.activeElement, okBtn);
  }

  function clearFormErrors(formEl) {
    if (!formEl) return;
    var errorEls = formEl.querySelectorAll('.field-error');
    for (var i = 0; i < errorEls.length; i++) {
      errorEls[i].textContent = '';
    }
    var invalidEls = formEl.querySelectorAll('.is-invalid');
    for (var j = 0; j < invalidEls.length; j++) {
      invalidEls[j].classList.remove('is-invalid');
      invalidEls[j].removeAttribute('aria-invalid');
    }
  }

  function showFieldErrors(fieldMap, errors) {
    var firstInvalidInput = null;
    var keys = Object.keys(fieldMap);
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var cfg = fieldMap[key];
      var errEl = $(cfg.errorId);
      var inputEl = $(cfg.inputId);
      if (errors[key]) {
        if (errEl) errEl.textContent = errors[key];
        if (inputEl) {
          inputEl.classList.add('is-invalid');
          inputEl.setAttribute('aria-invalid', 'true');
          if (!firstInvalidInput) firstInvalidInput = inputEl;
        }
      }
    }
    if (firstInvalidInput) {
      firstInvalidInput.focus();
    }
  }

  /* ========================================================================
     5. Rendering
     ======================================================================== */

  function getClientById(id) {
    for (var i = 0; i < state.data.clients.length; i++) {
      if (state.data.clients[i].id === id) return state.data.clients[i];
    }
    return null;
  }

  function getProjectById(id) {
    for (var i = 0; i < state.data.projects.length; i++) {
      if (state.data.projects[i].id === id) return state.data.projects[i];
    }
    return null;
  }

  function getInvoiceById(id) {
    for (var i = 0; i < state.data.invoices.length; i++) {
      if (state.data.invoices[i].id === id) return state.data.invoices[i];
    }
    return null;
  }

  function renderSortableHeader(columns, sortKey, sortDir) {
    var html = '<tr>';
    for (var i = 0; i < columns.length; i++) {
      var col = columns[i];
      var thClass = col.align === 'right' ? ' class="text-right"' : '';
      if (!col.sortable) {
        html += '<th scope="col"' + thClass + '>' + escapeHtml(col.label) + '</th>';
      } else {
        var isSorted = sortKey === col.key;
        var arrow = isSorted ? (sortDir === 'asc' ? '▲' : '▼') : '⇅';
        var ariaSort = isSorted
          ? sortDir === 'asc'
            ? 'ascending'
            : 'descending'
          : 'none';
        html +=
          '<th scope="col"' +
          thClass +
          ' aria-sort="' +
          ariaSort +
          '"><button type="button" class="sort-btn' +
          (isSorted ? ' is-sorted' : '') +
          '" data-sort-key="' +
          escapeHtml(col.key) +
          '"><span>' +
          escapeHtml(col.label) +
          '</span><span class="sort-arrow" aria-hidden="true">' +
          arrow +
          '</span></button></th>';
      }
    }
    html += '</tr>';
    return html;
  }

  function renderPagination(containerEl, meta, entity) {
    if (!containerEl) return;
    if (meta.total === 0) {
      containerEl.innerHTML =
        '<span class="pagination-info">Showing 0 to 0 of 0</span>';
      return;
    }
    containerEl.innerHTML =
      '<span class="pagination-info">Showing ' +
      meta.start +
      ' to ' +
      meta.end +
      ' of ' +
      meta.total +
      '</span>' +
      '<div class="pagination-controls">' +
      '<button type="button" class="btn btn-secondary btn-sm" data-page-entity="' +
      entity +
      '" data-page-action="prev"' +
      (meta.page <= 1 ? ' disabled' : '') +
      '>Previous</button>' +
      '<span class="pagination-page">Page ' +
      meta.page +
      ' of ' +
      meta.totalPages +
      '</span>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-page-entity="' +
      entity +
      '" data-page-action="next"' +
      (meta.page >= meta.totalPages ? ' disabled' : '') +
      '>Next</button>' +
      '</div>';
  }

  function syncToolbarButtonStates() {
    var hasClients = state.data.clients.length > 0;
    var hasProjects = state.data.projects.length > 0;

    var addProjectBtn = $('add-project-btn');
    var addProjectWrap = $('add-project-tooltip');
    if (addProjectBtn && addProjectWrap) {
      addProjectBtn.disabled = !hasClients;
      if (!hasClients) {
        addProjectWrap.setAttribute('title', 'Add a client first');
        addProjectBtn.setAttribute('title', 'Add a client first');
      } else {
        addProjectWrap.removeAttribute('title');
        addProjectBtn.removeAttribute('title');
      }
    }

    var welcomeAddProjectBtn = $('welcome-add-project-btn');
    if (welcomeAddProjectBtn) {
      welcomeAddProjectBtn.disabled = !hasClients;
      if (!hasClients) {
        welcomeAddProjectBtn.setAttribute('title', 'Add a client first');
      } else {
        welcomeAddProjectBtn.removeAttribute('title');
      }
    }

    var addInvoiceBtn = $('add-invoice-btn');
    var addInvoiceWrap = $('add-invoice-tooltip');
    if (addInvoiceBtn && addInvoiceWrap) {
      addInvoiceBtn.disabled = !hasProjects;
      if (!hasProjects) {
        addInvoiceWrap.setAttribute('title', 'Add a project first');
        addInvoiceBtn.setAttribute('title', 'Add a project first');
      } else {
        addInvoiceWrap.removeAttribute('title');
        addInvoiceBtn.removeAttribute('title');
      }
    }
  }

  function renderAll() {
    syncToolbarButtonStates();
    renderDashboard();
    renderClients();
    renderProjects();
    renderInvoices();
  }

  function renderActiveView() {
    syncToolbarButtonStates();
    if (state.activeView === 'dashboard') renderDashboard();
    else if (state.activeView === 'clients') renderClients();
    else if (state.activeView === 'projects') renderProjects();
    else if (state.activeView === 'invoices') renderInvoices();
  }

  function renderDashboard() {
    var stats = getDashboardMetrics(state.data);
    var statCards = [
      {
        label: 'Active Clients',
        value: stats.activeClients,
        color: 'stat-card-indigo',
        icon: ICONS.clients,
      },
      {
        label: 'Active Projects',
        value: stats.activeProjects,
        color: 'stat-card-blue',
        icon: ICONS.projects,
      },
      {
        label: 'Revenue Received',
        value: formatMoney(stats.revenueReceived),
        color: 'stat-card-green',
        icon: ICONS.revenue,
      },
      {
        label: 'Outstanding',
        value: formatMoney(stats.outstanding),
        color: 'stat-card-amber',
        icon: ICONS.outstanding,
      },
      {
        label: 'Overdue Invoices',
        value: stats.overdueInvoices,
        color: 'stat-card-red',
        icon: ICONS.overdue,
      },
    ];

    $('dashboard-stats').innerHTML = statCards
      .map(function (card) {
        return (
          '<article class="stat-card ' +
          card.color +
          '">' +
          '<div class="stat-card-top">' +
          '<span class="stat-label">' +
          escapeHtml(card.label) +
          '</span>' +
          '<span class="stat-icon">' +
          card.icon +
          '</span>' +
          '</div>' +
          '<div class="stat-value">' +
          escapeHtml(card.value) +
          '</div>' +
          '</article>'
        );
      })
      .join('');

    var isEmpty =
      state.data.clients.length === 0 &&
      state.data.projects.length === 0 &&
      state.data.invoices.length === 0;

    $('dashboard-welcome').hidden = !isEmpty;
    $('dashboard-panels').hidden = isEmpty;

    if (isEmpty) return;

    // Budget progress bars
    var budgetContainer = $('dashboard-budget-bars');
    if (state.data.projects.length === 0) {
      budgetContainer.innerHTML =
        '<div class="empty-state"><p class="empty-state-title">No projects yet</p><p class="empty-state-text">Create a project to start tracking invoiced amounts against its budget.</p><button type="button" class="btn btn-primary btn-sm" id="dash-empty-add-project">+ Add Project</button></div>';
      var btn = $('dash-empty-add-project');
      if (btn) {
        btn.addEventListener('click', function () {
          openProjectModal(null, btn);
        });
      }
    } else {
      budgetContainer.innerHTML = state.data.projects
        .map(function (project) {
          var client = getClientById(project.clientId);
          var summary = getProjectBillingSummary(project, state.data.invoices, 0);
          var pctWidth = Math.min(summary.percent, 100);
          var fillClass = 'progress-fill';
          if (summary.invoiced > summary.budget) fillClass += ' is-over';
          else if (summary.budget > 0 && summary.invoiced === summary.budget) {
            fillClass += ' is-complete';
          }
          var numClass =
            'budget-numbers' + (summary.invoiced > summary.budget ? ' is-over' : '');

          return (
            '<div class="budget-row">' +
            '<div class="budget-row-header">' +
            '<div>' +
            '<span class="budget-project-title">' +
            escapeHtml(project.title) +
            '</span>' +
            '<span class="budget-client-sep"> · ' +
            escapeHtml(client ? client.company : 'Unknown Client') +
            '</span>' +
            '</div>' +
            '<span class="' +
            numClass +
            '"><strong>' +
            escapeHtml(formatMoney(summary.invoiced)) +
            '</strong> / ' +
            escapeHtml(formatMoney(summary.budget)) +
            ' (' +
            summary.percent +
            '%)</span>' +
            '</div>' +
            '<div class="progress-track" role="progressbar" aria-valuenow="' +
            summary.percent +
            '" aria-valuemin="0" aria-valuemax="100" aria-label="' +
            escapeHtml(project.title) +
            ' budget progress">' +
            '<div class="' +
            fillClass +
            '" style="width:' +
            pctWidth +
            '%"></div>' +
            '</div>' +
            '<div class="budget-meta">' +
            '<span' +
            (summary.remaining < 0 ? ' class="budget-meta-over"' : '') +
            '>' +
            (summary.remaining >= 0
              ? 'Remaining: ' + escapeHtml(formatMoney(summary.remaining))
              : 'Over budget by ' + escapeHtml(formatMoney(Math.abs(summary.remaining)))) +
            '</span>' +
            '<span>Deadline: ' +
            escapeHtml(formatDate(project.deadline)) +
            '</span>' +
            '</div>' +
            '</div>'
          );
        })
        .join('');
    }

    // Projects Overview sorted by deadline
    var tbody = $('dashboard-projects-tbody');
    var sortedProjects = sortItems(state.data.projects, 'deadline', 'asc');
    if (sortedProjects.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="5"><div class="empty-state"><p class="empty-state-title">No projects to display</p><p class="empty-state-text">Add a project to see upcoming deadlines here.</p></div></td></tr>';
    } else {
      tbody.innerHTML = sortedProjects
        .map(function (project) {
          var client = getClientById(project.clientId);
          var late = isProjectLate(project);
          return (
            '<tr>' +
            '<td class="cell-primary">' +
            escapeHtml(project.title) +
            '</td>' +
            '<td>' +
            escapeHtml(client ? client.company : 'Unknown Client') +
            '</td>' +
            '<td class="text-right tabular">' +
            escapeHtml(formatMoney(project.budget)) +
            '</td>' +
            '<td class="tabular">' +
            escapeHtml(formatDate(project.deadline)) +
            '</td>' +
            '<td>' +
            getProjectStatusBadge(project.status, late) +
            '</td>' +
            '</tr>'
          );
        })
        .join('');
    }
  }

  function getFilteredClients() {
    var q = state.clients.search.trim().toLowerCase();
    var status = state.clients.status;
    var filtered = state.data.clients.filter(function (c) {
      if (status !== 'All' && c.status !== status) return false;
      if (!q) return true;
      return (
        c.company.toLowerCase().indexOf(q) !== -1 ||
        c.contactPerson.toLowerCase().indexOf(q) !== -1 ||
        String(c.email || '').toLowerCase().indexOf(q) !== -1 ||
        String(c.phone || '').toLowerCase().indexOf(q) !== -1
      );
    });
    return sortItems(
      filtered,
      state.clients.sortKey,
      state.clients.sortDir,
      function (client, key) {
        if (key === 'projectCount') {
          return getClientSummary(
            client.id,
            state.data.projects,
            state.data.invoices
          ).projectCount;
        }
        return client[key];
      }
    );
  }

  function renderClients() {
    var columns = [
      { key: 'company', label: 'Company', sortable: true },
      { key: 'contactPerson', label: 'Contact Person', sortable: true },
      { key: 'email', label: 'Email', sortable: true },
      { key: 'phone', label: 'Phone', sortable: true },
      { key: 'projectCount', label: 'Projects', sortable: true, align: 'right' },
      { key: 'status', label: 'Status', sortable: true },
      { key: 'actions', label: 'Actions', sortable: false },
    ];
    $('clients-thead').innerHTML = renderSortableHeader(
      columns,
      state.clients.sortKey,
      state.clients.sortDir
    );

    var filtered = getFilteredClients();
    var pageMeta = paginateItems(filtered, state.clients.page, PAGE_SIZE);
    state.clients.page = pageMeta.page;

    var tbody = $('clients-tbody');
    if (pageMeta.total === 0) {
      var hasAny = state.data.clients.length > 0;
      tbody.innerHTML =
        '<tr><td colspan="7"><div class="empty-state">' +
        '<p class="empty-state-title">' +
        (hasAny ? 'No matching clients found' : 'No clients yet') +
        '</p>' +
        '<p class="empty-state-text">' +
        (hasAny
          ? 'Try adjusting your search query or status filter.'
          : 'Click "+ Add Client" to create your first client profile.') +
        '</p>' +
        (hasAny
          ? '<button type="button" class="btn btn-secondary btn-sm" data-clear-filters="clients">Clear Filters</button>'
          : '') +
        '</div></td></tr>';
    } else {
      tbody.innerHTML = pageMeta.items
        .map(function (c) {
          var projectCount = getClientSummary(
            c.id,
            state.data.projects,
            state.data.invoices
          ).projectCount;
          return (
            '<tr>' +
            '<td><button type="button" class="link-btn" data-action="view-client" data-id="' +
            escapeHtml(c.id) +
            '">' +
            escapeHtml(c.company) +
            '</button></td>' +
            '<td>' +
            escapeHtml(c.contactPerson) +
            '</td>' +
            '<td>' +
            (c.email ? escapeHtml(c.email) : '<span class="cell-muted">—</span>') +
            '</td>' +
            '<td class="tabular">' +
            (c.phone ? escapeHtml(c.phone) : '<span class="cell-muted">—</span>') +
            '</td>' +
            '<td class="text-right tabular">' +
            projectCount +
            '</td>' +
            '<td>' +
            getClientStatusBadge(c.status) +
            '</td>' +
            '<td><div class="row-actions">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-action="edit-client" data-id="' +
            escapeHtml(c.id) +
            '" aria-label="Edit ' +
            escapeHtml(c.company) +
            '">Edit</button>' +
            '<button type="button" class="btn btn-danger-outline btn-sm" data-action="delete-client" data-id="' +
            escapeHtml(c.id) +
            '" aria-label="Delete ' +
            escapeHtml(c.company) +
            '">Delete</button>' +
            '</div></td>' +
            '</tr>'
          );
        })
        .join('');
    }

    renderPagination($('clients-pagination'), pageMeta, 'clients');
  }

  function getFilteredProjects() {
    var q = state.projects.search.trim().toLowerCase();
    var status = state.projects.status;
    var filtered = state.data.projects.filter(function (p) {
      if (status !== 'All' && p.status !== status) return false;
      if (!q) return true;
      var client = getClientById(p.clientId);
      var clientName = client ? client.company.toLowerCase() : '';
      return p.title.toLowerCase().indexOf(q) !== -1 || clientName.indexOf(q) !== -1;
    });
    return sortItems(
      filtered,
      state.projects.sortKey,
      state.projects.sortDir,
      function (project, key) {
        if (key === 'clientName') {
          var cl = getClientById(project.clientId);
          return cl ? cl.company : '';
        }
        return project[key];
      }
    );
  }

  function renderProjects() {
    var columns = [
      { key: 'title', label: 'Project', sortable: true },
      { key: 'clientName', label: 'Client', sortable: true },
      { key: 'budget', label: 'Budget', sortable: true, align: 'right' },
      { key: 'startDate', label: 'Start Date', sortable: true },
      { key: 'deadline', label: 'Deadline', sortable: true },
      { key: 'status', label: 'Status', sortable: true },
      { key: 'actions', label: 'Actions', sortable: false },
    ];
    $('projects-thead').innerHTML = renderSortableHeader(
      columns,
      state.projects.sortKey,
      state.projects.sortDir
    );

    var filtered = getFilteredProjects();
    var pageMeta = paginateItems(filtered, state.projects.page, PAGE_SIZE);
    state.projects.page = pageMeta.page;

    var tbody = $('projects-tbody');
    if (pageMeta.total === 0) {
      var hasAny = state.data.projects.length > 0;
      var hasClients = state.data.clients.length > 0;
      tbody.innerHTML =
        '<tr><td colspan="7"><div class="empty-state">' +
        '<p class="empty-state-title">' +
        (hasAny ? 'No matching projects found' : 'No projects yet') +
        '</p>' +
        '<p class="empty-state-text">' +
        (hasAny
          ? 'Try adjusting your search query or status filter.'
          : hasClients
          ? 'Click "+ Add Project" to add your first project.'
          : 'Add a client first before creating a project.') +
        '</p>' +
        (hasAny
          ? '<button type="button" class="btn btn-secondary btn-sm" data-clear-filters="projects">Clear Filters</button>'
          : '') +
        '</div></td></tr>';
    } else {
      tbody.innerHTML = pageMeta.items
        .map(function (p) {
          var client = getClientById(p.clientId);
          var late = isProjectLate(p);
          return (
            '<tr>' +
            '<td class="cell-primary">' +
            escapeHtml(p.title) +
            '</td>' +
            '<td>' +
            escapeHtml(client ? client.company : 'Unknown Client') +
            '</td>' +
            '<td class="text-right tabular">' +
            escapeHtml(formatMoney(p.budget)) +
            '</td>' +
            '<td class="tabular">' +
            escapeHtml(formatDate(p.startDate)) +
            '</td>' +
            '<td class="tabular">' +
            escapeHtml(formatDate(p.deadline)) +
            '</td>' +
            '<td>' +
            getProjectStatusBadge(p.status, late) +
            '</td>' +
            '<td><div class="row-actions">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-action="edit-project" data-id="' +
            escapeHtml(p.id) +
            '" aria-label="Edit ' +
            escapeHtml(p.title) +
            '">Edit</button>' +
            '<button type="button" class="btn btn-danger-outline btn-sm" data-action="delete-project" data-id="' +
            escapeHtml(p.id) +
            '" aria-label="Delete ' +
            escapeHtml(p.title) +
            '">Delete</button>' +
            '</div></td>' +
            '</tr>'
          );
        })
        .join('');
    }

    renderPagination($('projects-pagination'), pageMeta, 'projects');
  }

  function getFilteredInvoices() {
    var q = state.invoices.search.trim().toLowerCase();
    var statusFilter = state.invoices.status;
    var filtered = state.data.invoices.filter(function (inv) {
      var computedStatus = getInvoiceStatus(inv);
      if (statusFilter !== 'All' && computedStatus !== statusFilter) return false;
      if (!q) return true;
      var project = getProjectById(inv.projectId);
      var client = project ? getClientById(project.clientId) : null;
      return (
        inv.invoiceNo.toLowerCase().indexOf(q) !== -1 ||
        (project ? project.title.toLowerCase().indexOf(q) !== -1 : false) ||
        (client ? client.company.toLowerCase().indexOf(q) !== -1 : false)
      );
    });
    return sortItems(
      filtered,
      state.invoices.sortKey,
      state.invoices.sortDir,
      function (inv, key) {
        if (key === 'projectTitle') {
          var p = getProjectById(inv.projectId);
          return p ? p.title : '';
        }
        if (key === 'clientName') {
          var pr = getProjectById(inv.projectId);
          var cl = pr ? getClientById(pr.clientId) : null;
          return cl ? cl.company : '';
        }
        if (key === 'status') {
          return getInvoiceStatus(inv);
        }
        return inv[key];
      }
    );
  }

  function renderInvoices() {
    var columns = [
      { key: 'invoiceNo', label: 'Invoice No', sortable: true },
      { key: 'clientName', label: 'Client', sortable: true },
      { key: 'projectTitle', label: 'Project', sortable: true },
      { key: 'amount', label: 'Amount', sortable: true, align: 'right' },
      { key: 'issueDate', label: 'Issued', sortable: true },
      { key: 'dueDate', label: 'Due', sortable: true },
      { key: 'status', label: 'Status', sortable: true },
      { key: 'actions', label: 'Actions', sortable: false },
    ];
    $('invoices-thead').innerHTML = renderSortableHeader(
      columns,
      state.invoices.sortKey,
      state.invoices.sortDir
    );

    var filtered = getFilteredInvoices();
    var pageMeta = paginateItems(filtered, state.invoices.page, PAGE_SIZE);
    state.invoices.page = pageMeta.page;

    var tbody = $('invoices-tbody');
    if (pageMeta.total === 0) {
      var hasAny = state.data.invoices.length > 0;
      var hasProjects = state.data.projects.length > 0;
      tbody.innerHTML =
        '<tr><td colspan="8"><div class="empty-state">' +
        '<p class="empty-state-title">' +
        (hasAny ? 'No matching invoices found' : 'No invoices yet') +
        '</p>' +
        '<p class="empty-state-text">' +
        (hasAny
          ? 'Try adjusting your search query or status filter.'
          : hasProjects
          ? 'Click "+ Create Invoice" to issue your first invoice.'
          : 'Add a project first before creating an invoice.') +
        '</p>' +
        (hasAny
          ? '<button type="button" class="btn btn-secondary btn-sm" data-clear-filters="invoices">Clear Filters</button>'
          : '') +
        '</div></td></tr>';
    } else {
      tbody.innerHTML = pageMeta.items
        .map(function (inv) {
          var project = getProjectById(inv.projectId);
          var client = project ? getClientById(project.clientId) : null;
          var computedStatus = getInvoiceStatus(inv);
          return (
            '<tr>' +
            '<td class="cell-primary tabular">' +
            escapeHtml(inv.invoiceNo) +
            '</td>' +
            '<td>' +
            escapeHtml(client ? client.company : 'Unknown Client') +
            '</td>' +
            '<td>' +
            escapeHtml(project ? project.title : 'Unknown Project') +
            '</td>' +
            '<td class="text-right tabular">' +
            escapeHtml(formatMoney(inv.amount)) +
            '</td>' +
            '<td class="tabular">' +
            escapeHtml(formatDate(inv.issueDate)) +
            '</td>' +
            '<td class="tabular">' +
            escapeHtml(formatDate(inv.dueDate)) +
            '</td>' +
            '<td>' +
            getInvoiceStatusBadge(computedStatus, inv.paidDate) +
            '</td>' +
            '<td><div class="row-actions">' +
            (!inv.paid
              ? '<button type="button" class="btn btn-success-outline btn-sm" data-action="mark-paid" data-id="' +
                escapeHtml(inv.id) +
                '" aria-label="Mark ' +
                escapeHtml(inv.invoiceNo) +
                ' as paid">Mark Paid</button>'
              : '') +
            '<button type="button" class="btn btn-secondary btn-sm" data-action="print-invoice" data-id="' +
            escapeHtml(inv.id) +
            '" aria-label="Print ' +
            escapeHtml(inv.invoiceNo) +
            '">Print</button>' +
            '<button type="button" class="btn btn-danger-outline btn-sm" data-action="delete-invoice" data-id="' +
            escapeHtml(inv.id) +
            '" aria-label="Delete ' +
            escapeHtml(inv.invoiceNo) +
            '">Delete</button>' +
            '</div></td>' +
            '</tr>'
          );
        })
        .join('');
    }

    renderPagination($('invoices-pagination'), pageMeta, 'invoices');
  }

  function openClientDetailsModal(clientId, opener) {
    var client = getClientById(clientId);
    if (!client) return;

    var summary = getClientSummary(
      client.id,
      state.data.projects,
      state.data.invoices
    );

    $('client-details-title').textContent = client.company;

    var projectsHtml = '';
    if (summary.projects.length === 0) {
      projectsHtml =
        '<div class="empty-state"><p class="empty-state-title">No projects yet</p><p class="empty-state-text">This client does not have any assigned projects.</p></div>';
    } else {
      projectsHtml =
        '<div class="table-wrapper"><table class="data-table" style="min-width:480px"><thead><tr>' +
        '<th>Project</th><th class="text-right">Budget</th><th>Deadline</th><th>Status</th>' +
        '</tr></thead><tbody>' +
        summary.projects
          .map(function (p) {
            return (
              '<tr>' +
              '<td class="cell-primary">' +
              escapeHtml(p.title) +
              '</td>' +
              '<td class="text-right tabular">' +
              escapeHtml(formatMoney(p.budget)) +
              '</td>' +
              '<td class="tabular">' +
              escapeHtml(formatDate(p.deadline)) +
              '</td>' +
              '<td>' +
              getProjectStatusBadge(p.status, isProjectLate(p)) +
              '</td>' +
              '</tr>'
            );
          })
          .join('') +
        '</tbody></table></div>';
    }

    $('client-details-body').innerHTML =
      '<div class="details-header-meta">' +
      '<div class="details-contact-list">' +
      '<div><strong>Contact:</strong> ' +
      escapeHtml(client.contactPerson) +
      '</div>' +
      '<div><strong>Email:</strong> ' +
      (client.email ? escapeHtml(client.email) : '—') +
      '</div>' +
      '<div><strong>Phone:</strong> ' +
      (client.phone ? escapeHtml(client.phone) : '—') +
      '</div>' +
      '</div>' +
      getClientStatusBadge(client.status) +
      '</div>' +
      '<div class="details-summary-grid">' +
      '<div class="details-metric"><div class="details-metric-label">Total Billed</div><div class="details-metric-value">' +
      escapeHtml(formatMoney(summary.billed)) +
      '</div></div>' +
      '<div class="details-metric"><div class="details-metric-label">Total Paid</div><div class="details-metric-value is-green">' +
      escapeHtml(formatMoney(summary.paid)) +
      '</div></div>' +
      '<div class="details-metric"><div class="details-metric-label">Outstanding</div><div class="details-metric-value is-amber">' +
      escapeHtml(formatMoney(summary.outstanding)) +
      '</div></div>' +
      '</div>' +
      '<h3 class="details-section-title">Projects (' +
      summary.projectCount +
      ')</h3>' +
      projectsHtml;

    openModal('client-details-modal', opener);
  }

  function openPrintInvoiceModal(invoiceId, opener) {
    var inv = getInvoiceById(invoiceId);
    if (!inv) return;
    var project = getProjectById(inv.projectId);
    var client = project ? getClientById(project.clientId) : null;
    var status = getInvoiceStatus(inv);

    $('print-modal-title').textContent = 'Invoice ' + inv.invoiceNo;
    $('print-invoice-content').innerHTML =
      '<div class="invoice-doc">' +
      '<div class="invoice-doc-top">' +
      '<div>' +
      '<div class="invoice-doc-brand">ClientPro</div>' +
      '<p class="invoice-doc-sub">Client Management & Billing</p>' +
      '</div>' +
      '<div class="invoice-doc-title-block">' +
      '<div class="invoice-doc-label">INVOICE</div>' +
      '<div class="invoice-doc-no">' +
      escapeHtml(inv.invoiceNo) +
      '</div>' +
      renderBadge(
        status,
        status === 'Paid' ? 'green' : status === 'Overdue' ? 'red' : 'amber'
      ) +
      '</div>' +
      '</div>' +
      '<div class="invoice-doc-meta">' +
      '<div>' +
      '<h3>BILL TO</h3>' +
      '<p><strong>' +
      escapeHtml(client ? client.company : 'Unknown Client') +
      '</strong></p>' +
      '<p>' +
      escapeHtml(client ? client.contactPerson : '') +
      '</p>' +
      (client && client.email ? '<p>' + escapeHtml(client.email) + '</p>' : '') +
      (client && client.phone ? '<p>' + escapeHtml(client.phone) + '</p>' : '') +
      '</div>' +
      '<div class="invoice-doc-dates">' +
      '<h3>INVOICE DATES</h3>' +
      '<p><strong>Issued:</strong> ' +
      escapeHtml(formatDate(inv.issueDate)) +
      '</p>' +
      '<p><strong>Due Date:</strong> ' +
      escapeHtml(formatDate(inv.dueDate)) +
      '</p>' +
      (inv.paid && inv.paidDate
        ? '<p><strong>Paid On:</strong> ' +
          escapeHtml(formatDate(inv.paidDate)) +
          '</p>'
        : '') +
      '</div>' +
      '</div>' +
      '<table class="invoice-doc-table">' +
      '<thead><tr><th>Description</th><th>Project Status</th><th class="text-right">Amount</th></tr></thead>' +
      '<tbody><tr>' +
      '<td><strong>' +
      escapeHtml(project ? project.title : 'Project Services') +
      '</strong><br /><span style="font-size:0.8rem;color:#64748b">Project Budget: ' +
      escapeHtml(formatMoney(project ? project.budget : 0)) +
      '</span></td>' +
      '<td>' +
      escapeHtml(project ? project.status : '—') +
      '</td>' +
      '<td class="text-right tabular"><strong>' +
      escapeHtml(formatMoney(inv.amount)) +
      '</strong></td>' +
      '</tr></tbody>' +
      '</table>' +
      '<div class="invoice-doc-total">' +
      '<div class="invoice-doc-total-box">' +
      '<span class="invoice-doc-total-label">' +
      (inv.paid ? 'Total Paid' : 'Total Due') +
      '</span>' +
      '<span class="invoice-doc-total-amount">' +
      escapeHtml(formatMoney(inv.amount)) +
      '</span>' +
      '</div>' +
      '</div>' +
      '<div class="invoice-doc-footer">' +
      'Thank you for your business. Generated with ClientPro.' +
      '</div>' +
      '</div>';

    openModal('print-modal', opener, $('print-trigger-btn'));
  }

  /* ========================================================================
     6. Forms & CRUD Actions
     ======================================================================== */

  function openClientModal(clientId, opener) {
    var form = $('client-form');
    clearFormErrors(form);

    if (clientId) {
      var client = getClientById(clientId);
      if (!client) return;
      $('client-modal-title').textContent = 'Edit Client';
      $('client-save-btn').textContent = 'Save Changes';
      $('client-id').value = client.id;
      $('client-company').value = client.company;
      $('client-contact').value = client.contactPerson;
      $('client-email').value = client.email || '';
      $('client-phone').value = client.phone || '';
      $('client-status').value = client.status;
    } else {
      $('client-modal-title').textContent = 'Add Client';
      $('client-save-btn').textContent = 'Save Client';
      form.reset();
      $('client-id').value = '';
      $('client-status').value = 'Active';
    }

    openModal('client-modal', opener, $('client-company'));
  }

  function handleClientSubmit(e) {
    e.preventDefault();
    var form = $('client-form');
    clearFormErrors(form);

    var editingId = $('client-id').value.trim() || null;
    var validation = validateClient(
      {
        company: $('client-company').value,
        contactPerson: $('client-contact').value,
        email: $('client-email').value,
        phone: $('client-phone').value,
        status: $('client-status').value,
      },
      state.data.clients,
      editingId
    );

    if (!validation.valid) {
      showFieldErrors(
        {
          company: { inputId: 'client-company', errorId: 'error-client-company' },
          contactPerson: {
            inputId: 'client-contact',
            errorId: 'error-client-contact',
          },
          email: { inputId: 'client-email', errorId: 'error-client-email' },
          phone: { inputId: 'client-phone', errorId: 'error-client-phone' },
          status: { inputId: 'client-status', errorId: 'error-client-status' },
        },
        validation.errors
      );
      showToast('Please fix the highlighted client fields.', 'error');
      return;
    }

    if (editingId) {
      var existing = getClientById(editingId);
      if (existing) {
        existing.company = validation.value.company;
        existing.contactPerson = validation.value.contactPerson;
        existing.email = validation.value.email;
        existing.phone = validation.value.phone;
        existing.status = validation.value.status;
      }
      saveData(state.data);
      closeModal('client-modal');
      renderAll();
      showToast('Client updated successfully.', 'success');
    } else {
      state.data.clients.push({
        id: generateId('cli'),
        company: validation.value.company,
        contactPerson: validation.value.contactPerson,
        email: validation.value.email,
        phone: validation.value.phone,
        status: validation.value.status,
      });
      saveData(state.data);
      closeModal('client-modal');
      renderAll();
      showToast('Client added successfully.', 'success');
    }
  }

  function promptDeleteClient(clientId, opener) {
    var client = getClientById(clientId);
    if (!client) return;
    var counts = getClientCascadeCounts(
      client.id,
      state.data.projects,
      state.data.invoices
    );
    var pLabel = counts.projects === 1 ? 'project' : 'projects';
    var iLabel = counts.invoices === 1 ? 'invoice' : 'invoices';

    showConfirm({
      title: 'Delete Client',
      message:
        'Delete "' +
        client.company +
        '"? This will also permanently delete ' +
        counts.projects +
        ' ' +
        pLabel +
        ' and ' +
        counts.invoices +
        ' ' +
        iLabel +
        '. This action cannot be undone.',
      confirmLabel: 'Delete Client',
      confirmClass: 'btn-danger',
      opener: opener,
      onConfirm: function () {
        var removedProjectIds = {};
        state.data.projects = state.data.projects.filter(function (p) {
          if (p.clientId === client.id) {
            removedProjectIds[p.id] = true;
            return false;
          }
          return true;
        });
        state.data.invoices = state.data.invoices.filter(function (inv) {
          return !removedProjectIds[inv.projectId];
        });
        state.data.clients = state.data.clients.filter(function (c) {
          return c.id !== client.id;
        });
        saveData(state.data);
        renderAll();
        showToast(
          'Deleted "' +
            client.company +
            '" along with ' +
            counts.projects +
            ' ' +
            pLabel +
            ' and ' +
            counts.invoices +
            ' ' +
            iLabel +
            '.',
          'success'
        );
      },
    });
  }

  function openProjectModal(projectId, opener) {
    if (!projectId && state.data.clients.length === 0) {
      showToast('Add a client first before creating a project.', 'error');
      return;
    }

    var form = $('project-form');
    clearFormErrors(form);

    var select = $('project-client');
    select.innerHTML =
      '<option value="">Select a client...</option>' +
      state.data.clients
        .map(function (c) {
          return (
            '<option value="' +
            escapeHtml(c.id) +
            '">' +
            escapeHtml(c.company) +
            (c.status === 'Inactive' ? ' (Inactive)' : '') +
            '</option>'
          );
        })
        .join('');

    if (projectId) {
      var project = getProjectById(projectId);
      if (!project) return;
      $('project-modal-title').textContent = 'Edit Project';
      $('project-save-btn').textContent = 'Save Changes';
      $('project-id').value = project.id;
      $('project-title').value = project.title;
      $('project-client').value = project.clientId;
      $('project-budget').value = project.budget;
      $('project-status').value = project.status;
      $('project-start-date').value = project.startDate;
      $('project-deadline').value = project.deadline;
    } else {
      var today = getTodayISO();
      $('project-modal-title').textContent = 'Add Project';
      $('project-save-btn').textContent = 'Save Project';
      form.reset();
      $('project-id').value = '';
      $('project-status').value = 'Planning';
      $('project-start-date').value = today;
      $('project-deadline').value = addDays(today, 30);
    }

    openModal('project-modal', opener, $('project-title'));
  }

  function handleProjectSubmit(e) {
    e.preventDefault();
    var form = $('project-form');
    clearFormErrors(form);

    var editingId = $('project-id').value.trim() || null;
    var validation = validateProject(
      {
        title: $('project-title').value,
        clientId: $('project-client').value,
        budget: $('project-budget').value,
        status: $('project-status').value,
        startDate: $('project-start-date').value,
        deadline: $('project-deadline').value,
      },
      state.data.clients
    );

    if (!validation.valid) {
      showFieldErrors(
        {
          title: { inputId: 'project-title', errorId: 'error-project-title' },
          clientId: { inputId: 'project-client', errorId: 'error-project-client' },
          budget: { inputId: 'project-budget', errorId: 'error-project-budget' },
          status: { inputId: 'project-status', errorId: 'error-project-status' },
          startDate: {
            inputId: 'project-start-date',
            errorId: 'error-project-start-date',
          },
          deadline: {
            inputId: 'project-deadline',
            errorId: 'error-project-deadline',
          },
        },
        validation.errors
      );
      showToast('Please fix the highlighted project fields.', 'error');
      return;
    }

    if (editingId) {
      var existing = getProjectById(editingId);
      if (existing) {
        existing.title = validation.value.title;
        existing.clientId = validation.value.clientId;
        existing.budget = validation.value.budget;
        existing.status = validation.value.status;
        existing.startDate = validation.value.startDate;
        existing.deadline = validation.value.deadline;
      }
      saveData(state.data);
      closeModal('project-modal');
      renderAll();
      showToast('Project updated successfully.', 'success');
    } else {
      state.data.projects.push({
        id: generateId('prj'),
        title: validation.value.title,
        clientId: validation.value.clientId,
        budget: validation.value.budget,
        status: validation.value.status,
        startDate: validation.value.startDate,
        deadline: validation.value.deadline,
      });
      saveData(state.data);
      closeModal('project-modal');
      renderAll();
      showToast('Project added successfully.', 'success');
    }
  }

  function promptDeleteProject(projectId, opener) {
    var project = getProjectById(projectId);
    if (!project) return;
    var counts = getProjectCascadeCounts(project.id, state.data.invoices);
    var iLabel = counts.invoices === 1 ? 'invoice' : 'invoices';

    showConfirm({
      title: 'Delete Project',
      message:
        'Delete "' +
        project.title +
        '"? This will also permanently delete ' +
        counts.invoices +
        ' ' +
        iLabel +
        '. This action cannot be undone.',
      confirmLabel: 'Delete Project',
      confirmClass: 'btn-danger',
      opener: opener,
      onConfirm: function () {
        state.data.invoices = state.data.invoices.filter(function (inv) {
          return inv.projectId !== project.id;
        });
        state.data.projects = state.data.projects.filter(function (p) {
          return p.id !== project.id;
        });
        saveData(state.data);
        renderAll();
        showToast(
          'Deleted "' +
            project.title +
            '" and ' +
            counts.invoices +
            ' ' +
            iLabel +
            '.',
          'success'
        );
      },
    });
  }

  function updateInvoiceBudgetHint() {
    var projectId = $('invoice-project').value;
    var amount = Number($('invoice-amount').value);
    var hintEl = $('invoice-budget-hint');
    var warningWrap = $('invoice-budget-warning');
    var warningText = $('invoice-budget-warning-text');

    var project = getProjectById(projectId);
    if (!project) {
      hintEl.innerHTML =
        '<div class="budget-hint-item"><span class="budget-hint-label">Budget</span><span class="budget-hint-val">—</span></div>' +
        '<div class="budget-hint-item"><span class="budget-hint-label">Already Invoiced</span><span class="budget-hint-val">—</span></div>' +
        '<div class="budget-hint-item"><span class="budget-hint-label">Remaining Budget</span><span class="budget-hint-val">—</span></div>';
      warningWrap.hidden = true;
      return;
    }

    var summary = getProjectBillingSummary(
      project,
      state.data.invoices,
      Number.isFinite(amount) && amount > 0 ? amount : 0
    );

    hintEl.innerHTML =
      '<div class="budget-hint-item"><span class="budget-hint-label">Budget</span><span class="budget-hint-val">' +
      escapeHtml(formatMoney(summary.budget)) +
      '</span></div>' +
      '<div class="budget-hint-item"><span class="budget-hint-label">Already Invoiced</span><span class="budget-hint-val">' +
      escapeHtml(formatMoney(summary.invoiced)) +
      '</span></div>' +
      '<div class="budget-hint-item"><span class="budget-hint-label">Remaining Budget</span><span class="budget-hint-val' +
      (summary.remaining < 0 ? ' is-negative' : '') +
      '">' +
      escapeHtml(formatMoney(summary.remaining)) +
      '</span></div>';

    if (summary.isOverBudget) {
      warningWrap.hidden = false;
      warningText.textContent =
        'Warning: This invoice brings total invoiced to ' +
        formatMoney(summary.projectedTotal) +
        ', exceeding the ' +
        formatMoney(summary.budget) +
        ' budget by ' +
        formatMoney(summary.overAmount) +
        '. You can still save after confirming.';
    } else {
      warningWrap.hidden = true;
    }
  }

  function openInvoiceModal(opener) {
    if (state.data.projects.length === 0) {
      showToast('Add a project first before creating an invoice.', 'error');
      return;
    }

    var form = $('invoice-form');
    clearFormErrors(form);
    form.reset();

    var select = $('invoice-project');
    select.innerHTML = state.data.projects
      .map(function (p) {
        var client = getClientById(p.clientId);
        return (
          '<option value="' +
          escapeHtml(p.id) +
          '">' +
          escapeHtml(p.title) +
          ' — ' +
          escapeHtml(client ? client.company : 'Unknown Client') +
          '</option>'
        );
      })
      .join('');

    var today = getTodayISO();
    $('invoice-issue-date').value = today;
    $('invoice-due-date').value = addDays(today, 14);
    $('invoice-next-number').textContent = formatInvoiceNumber(
      computeNextInvoiceSeq(state.data.invoices, state.data.nextInvoiceSeq)
    );
    updateInvoiceBudgetHint();

    openModal('invoice-modal', opener, $('invoice-amount'));
  }

  function finalizeCreateInvoice(values) {
    var seq = computeNextInvoiceSeq(
      state.data.invoices,
      state.data.nextInvoiceSeq
    );
    var invoiceNo = formatInvoiceNumber(seq);
    state.data.invoices.push({
      id: generateId('inv'),
      invoiceNo: invoiceNo,
      projectId: values.projectId,
      amount: values.amount,
      issueDate: values.issueDate,
      dueDate: values.dueDate,
      paid: false,
      paidDate: null,
    });
    state.data.nextInvoiceSeq = seq + 1;
    saveData(state.data);
    closeModal('invoice-modal');
    renderAll();
    showToast('Invoice ' + invoiceNo + ' created successfully.', 'success');
  }

  function handleInvoiceSubmit(e) {
    e.preventDefault();
    var form = $('invoice-form');
    clearFormErrors(form);

    var validation = validateInvoice(
      {
        projectId: $('invoice-project').value,
        amount: $('invoice-amount').value,
        issueDate: $('invoice-issue-date').value,
        dueDate: $('invoice-due-date').value,
      },
      state.data.projects
    );

    if (!validation.valid) {
      showFieldErrors(
        {
          projectId: {
            inputId: 'invoice-project',
            errorId: 'error-invoice-project',
          },
          amount: { inputId: 'invoice-amount', errorId: 'error-invoice-amount' },
          issueDate: {
            inputId: 'invoice-issue-date',
            errorId: 'error-invoice-issue-date',
          },
          dueDate: {
            inputId: 'invoice-due-date',
            errorId: 'error-invoice-due-date',
          },
        },
        validation.errors
      );
      showToast('Please fix the highlighted invoice fields.', 'error');
      return;
    }

    var project = getProjectById(validation.value.projectId);
    var summary = getProjectBillingSummary(
      project,
      state.data.invoices,
      validation.value.amount
    );

    // Budget check rule: allow saving over-budget invoices only after explicit user confirmation.
    if (summary.isOverBudget) {
      showConfirm({
        title: 'Invoice Exceeds Budget',
        message:
          'This invoice brings total invoiced for "' +
          project.title +
          '" to ' +
          formatMoney(summary.projectedTotal) +
          ', which exceeds its budget of ' +
          formatMoney(summary.budget) +
          ' by ' +
          formatMoney(summary.overAmount) +
          '. Do you still want to save this invoice?',
        confirmLabel: 'Save Anyway',
        confirmClass: 'btn-primary',
        opener: $('invoice-save-btn'),
        onConfirm: function () {
          finalizeCreateInvoice(validation.value);
        },
      });
      return;
    }

    finalizeCreateInvoice(validation.value);
  }

  function markInvoicePaid(invoiceId) {
    var inv = getInvoiceById(invoiceId);
    if (!inv || inv.paid) return;
    inv.paid = true;
    inv.paidDate = getTodayISO();
    saveData(state.data);
    renderAll();
    showToast(
      'Invoice ' + inv.invoiceNo + ' marked as Paid (' + formatDate(inv.paidDate) + ').',
      'success'
    );
  }

  function promptDeleteInvoice(invoiceId, opener) {
    var inv = getInvoiceById(invoiceId);
    if (!inv) return;
    showConfirm({
      title: 'Delete Invoice',
      message:
        'Delete invoice ' +
        inv.invoiceNo +
        ' (' +
        formatMoney(inv.amount) +
        ')? This action cannot be undone.',
      confirmLabel: 'Delete Invoice',
      confirmClass: 'btn-danger',
      opener: opener,
      onConfirm: function () {
        state.data.invoices = state.data.invoices.filter(function (item) {
          return item.id !== inv.id;
        });
        saveData(state.data);
        renderAll();
        showToast('Invoice ' + inv.invoiceNo + ' deleted.', 'success');
      },
    });
  }

  /* ========================================================================
     7. Export, Backup & Restore
     ======================================================================== */

  function triggerDownload(content, filename, mimeType) {
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 100);
  }

  function exportClientsCsv() {
    var list = getFilteredClients();
    var headers = [
      'Company',
      'Contact Person',
      'Email',
      'Phone',
      'Projects',
      'Status',
    ];
    var rows = list.map(function (c) {
      var count = getClientSummary(
        c.id,
        state.data.projects,
        state.data.invoices
      ).projectCount;
      return [c.company, c.contactPerson, c.email || '', c.phone || '', count, c.status];
    });
    // Prefix UTF-8 BOM so spreadsheet software renders ৳ and Unicode correctly.
    triggerDownload(
      '\uFEFF' + buildCsv(headers, rows),
      'clientpro-clients-' + getTodayISO() + '.csv',
      'text/csv;charset=utf-8;'
    );
    showToast('Exported ' + rows.length + ' client rows to CSV.', 'success');
  }

  function exportProjectsCsv() {
    var list = getFilteredProjects();
    var headers = [
      'Project',
      'Client',
      'Budget (BDT)',
      'Start Date',
      'Deadline',
      'Status',
      'Late',
    ];
    var rows = list.map(function (p) {
      var client = getClientById(p.clientId);
      return [
        p.title,
        client ? client.company : 'Unknown Client',
        p.budget,
        p.startDate,
        p.deadline,
        p.status,
        isProjectLate(p) ? 'Yes' : 'No',
      ];
    });
    triggerDownload(
      '\uFEFF' + buildCsv(headers, rows),
      'clientpro-projects-' + getTodayISO() + '.csv',
      'text/csv;charset=utf-8;'
    );
    showToast('Exported ' + rows.length + ' project rows to CSV.', 'success');
  }

  function exportInvoicesCsv() {
    var list = getFilteredInvoices();
    var headers = [
      'Invoice No',
      'Client',
      'Project',
      'Amount (BDT)',
      'Issue Date',
      'Due Date',
      'Status',
      'Paid Date',
    ];
    var rows = list.map(function (inv) {
      var project = getProjectById(inv.projectId);
      var client = project ? getClientById(project.clientId) : null;
      return [
        inv.invoiceNo,
        client ? client.company : 'Unknown Client',
        project ? project.title : 'Unknown Project',
        inv.amount,
        inv.issueDate,
        inv.dueDate,
        getInvoiceStatus(inv),
        inv.paidDate || '',
      ];
    });
    triggerDownload(
      '\uFEFF' + buildCsv(headers, rows),
      'clientpro-invoices-' + getTodayISO() + '.csv',
      'text/csv;charset=utf-8;'
    );
    showToast('Exported ' + rows.length + ' invoice rows to CSV.', 'success');
  }

  function backupDataJson() {
    var payload = {
      app: 'ClientPro',
      version: 1,
      exportedAt: new Date().toISOString(),
      clients: state.data.clients,
      projects: state.data.projects,
      invoices: state.data.invoices,
      nextInvoiceSeq: computeNextInvoiceSeq(
        state.data.invoices,
        state.data.nextInvoiceSeq
      ),
    };
    triggerDownload(
      JSON.stringify(payload, null, 2),
      'clientpro-backup-' + getTodayISO() + '.json',
      'application/json;charset=utf-8;'
    );
    showToast('Backup JSON downloaded successfully.', 'success');
  }

  function handleRestoreFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || ''));
        var check = validateBackupData(parsed);
        if (!check.valid) {
          showToast('Invalid backup file: ' + check.error, 'error');
          return;
        }
        state.data = {
          clients: parsed.clients,
          projects: parsed.projects,
          invoices: parsed.invoices,
          nextInvoiceSeq: computeNextInvoiceSeq(
            parsed.invoices,
            parsed.nextInvoiceSeq
          ),
        };
        saveData(state.data);
        state.clients.page = 1;
        state.projects.page = 1;
        state.invoices.page = 1;
        renderAll();
        showToast(
          'Backup restored (' +
            state.data.clients.length +
            ' clients, ' +
            state.data.projects.length +
            ' projects, ' +
            state.data.invoices.length +
            ' invoices).',
          'success'
        );
      } catch (err) {
        showToast('Could not read backup file. Please choose valid JSON.', 'error');
      }
    };
    reader.onerror = function () {
      showToast('Failed to read the selected file.', 'error');
    };
    reader.readAsText(file);
  }

  function promptResetSampleData(opener) {
    showConfirm({
      title: 'Reset Sample Data',
      message:
        'Replace all current clients, projects, and invoices with the default sample dataset? Download a backup first if you want to keep your changes.',
      confirmLabel: 'Reset Data',
      confirmClass: 'btn-danger',
      opener: opener,
      onConfirm: function () {
        state.data = createSampleData();
        saveData(state.data);
        state.clients = {
          search: '',
          status: 'All',
          sortKey: 'company',
          sortDir: 'asc',
          page: 1,
        };
        state.projects = {
          search: '',
          status: 'All',
          sortKey: 'deadline',
          sortDir: 'asc',
          page: 1,
        };
        state.invoices = {
          search: '',
          status: 'All',
          sortKey: 'invoiceNo',
          sortDir: 'desc',
          page: 1,
        };
        $('clients-search').value = '';
        $('clients-status-filter').value = 'All';
        $('projects-search').value = '';
        $('projects-status-filter').value = 'All';
        $('invoices-search').value = '';
        $('invoices-status-filter').value = 'All';
        renderAll();
        showToast('Sample data restored.', 'success');
      },
    });
  }

  /* ========================================================================
     8. Event Listeners & Initialization
     ======================================================================== */

  function bindSortAndPagination(theadId, entity, renderFn) {
    var thead = $(theadId);
    if (!thead) return;
    thead.addEventListener('click', function (e) {
      var btn = e.target.closest('.sort-btn');
      if (!btn) return;
      var key = btn.getAttribute('data-sort-key');
      if (!key) return;
      if (state[entity].sortKey === key) {
        state[entity].sortDir = state[entity].sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        state[entity].sortKey = key;
        state[entity].sortDir = 'asc';
      }
      state[entity].page = 1;
      renderFn();
    });
  }

  function initEventListeners() {
    // Navigation buttons (sidebar + dashboard "View all")
    document.addEventListener('click', function (e) {
      var navBtn = e.target.closest('[data-nav]');
      if (navBtn) {
        navigateTo(navBtn.getAttribute('data-nav'));
        return;
      }

      var closeBtn = e.target.closest('[data-modal-close]');
      if (closeBtn) {
        var modalEl = closeBtn.closest('.modal-overlay');
        if (modalEl) closeModal(modalEl.id);
        return;
      }

      var clearBtn = e.target.closest('[data-clear-filters]');
      if (clearBtn) {
        var target = clearBtn.getAttribute('data-clear-filters');
        if (target === 'clients') {
          state.clients.search = '';
          state.clients.status = 'All';
          state.clients.page = 1;
          $('clients-search').value = '';
          $('clients-status-filter').value = 'All';
          renderClients();
        } else if (target === 'projects') {
          state.projects.search = '';
          state.projects.status = 'All';
          state.projects.page = 1;
          $('projects-search').value = '';
          $('projects-status-filter').value = 'All';
          renderProjects();
        } else if (target === 'invoices') {
          state.invoices.search = '';
          state.invoices.status = 'All';
          state.invoices.page = 1;
          $('invoices-search').value = '';
          $('invoices-status-filter').value = 'All';
          renderInvoices();
        }
        return;
      }

      var pageBtn = e.target.closest('[data-page-entity]');
      if (pageBtn && !pageBtn.disabled) {
        var entity = pageBtn.getAttribute('data-page-entity');
        var action = pageBtn.getAttribute('data-page-action');
        state[entity].page += action === 'next' ? 1 : -1;
        if (entity === 'clients') renderClients();
        else if (entity === 'projects') renderProjects();
        else if (entity === 'invoices') renderInvoices();
        return;
      }

      var actionBtn = e.target.closest('[data-action]');
      if (actionBtn) {
        var act = actionBtn.getAttribute('data-action');
        var id = actionBtn.getAttribute('data-id');
        if (act === 'view-client') openClientDetailsModal(id, actionBtn);
        else if (act === 'edit-client') openClientModal(id, actionBtn);
        else if (act === 'delete-client') promptDeleteClient(id, actionBtn);
        else if (act === 'edit-project') openProjectModal(id, actionBtn);
        else if (act === 'delete-project') promptDeleteProject(id, actionBtn);
        else if (act === 'mark-paid') markInvoicePaid(id);
        else if (act === 'print-invoice') openPrintInvoiceModal(id, actionBtn);
        else if (act === 'delete-invoice') promptDeleteInvoice(id, actionBtn);
      }
    });

    // Close modals when clicking the backdrop overlay directly
    var overlays = document.querySelectorAll('.modal-overlay');
    for (var i = 0; i < overlays.length; i++) {
      overlays[i].addEventListener('click', function (e) {
        if (e.target === e.currentTarget) {
          closeModal(e.currentTarget.id);
        }
      });
    }

    // Esc closes active modal or mobile sidebar
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (state.activeModalId) {
          closeModal(state.activeModalId);
        } else if ($('sidebar').classList.contains('is-open')) {
          closeMobileSidebar();
          $('mobile-menu-btn').focus();
        }
      }
    });

    // Mobile sidebar controls
    $('mobile-menu-btn').addEventListener('click', openMobileSidebar);
    $('sidebar-close-btn').addEventListener('click', closeMobileSidebar);
    $('sidebar-overlay').addEventListener('click', closeMobileSidebar);

    // Sidebar utility buttons
    $('theme-toggle-btn').addEventListener('click', function () {
      var next = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      saveTheme(next);
      showToast(
        next === 'dark' ? 'Dark mode enabled.' : 'Light mode enabled.',
        'success'
      );
    });

    $('backup-data-btn').addEventListener('click', backupDataJson);
    $('restore-data-btn').addEventListener('click', function () {
      var fileInput = $('restore-file-input');
      fileInput.value = '';
      fileInput.click();
    });
    $('restore-file-input').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      handleRestoreFile(file);
    });
    $('reset-sample-btn').addEventListener('click', function () {
      promptResetSampleData($('reset-sample-btn'));
    });

    // Welcome state CTA buttons
    $('welcome-add-client-btn').addEventListener('click', function () {
      openClientModal(null, $('welcome-add-client-btn'));
    });
    $('welcome-add-project-btn').addEventListener('click', function () {
      openProjectModal(null, $('welcome-add-project-btn'));
    });

    // Add buttons
    $('add-client-btn').addEventListener('click', function () {
      openClientModal(null, $('add-client-btn'));
    });
    $('add-project-btn').addEventListener('click', function () {
      openProjectModal(null, $('add-project-btn'));
    });
    $('add-invoice-btn').addEventListener('click', function () {
      openInvoiceModal($('add-invoice-btn'));
    });

    // CSV exports
    $('clients-export-btn').addEventListener('click', exportClientsCsv);
    $('projects-export-btn').addEventListener('click', exportProjectsCsv);
    $('invoices-export-btn').addEventListener('click', exportInvoicesCsv);

    // Search & filter controls
    $('clients-search').addEventListener('input', function (e) {
      state.clients.search = e.target.value;
      state.clients.page = 1;
      renderClients();
    });
    $('clients-status-filter').addEventListener('change', function (e) {
      state.clients.status = e.target.value;
      state.clients.page = 1;
      renderClients();
    });

    $('projects-search').addEventListener('input', function (e) {
      state.projects.search = e.target.value;
      state.projects.page = 1;
      renderProjects();
    });
    $('projects-status-filter').addEventListener('change', function (e) {
      state.projects.status = e.target.value;
      state.projects.page = 1;
      renderProjects();
    });

    $('invoices-search').addEventListener('input', function (e) {
      state.invoices.search = e.target.value;
      state.invoices.page = 1;
      renderInvoices();
    });
    $('invoices-status-filter').addEventListener('change', function (e) {
      state.invoices.status = e.target.value;
      state.invoices.page = 1;
      renderInvoices();
    });

    // Table sorting
    bindSortAndPagination('clients-thead', 'clients', renderClients);
    bindSortAndPagination('projects-thead', 'projects', renderProjects);
    bindSortAndPagination('invoices-thead', 'invoices', renderInvoices);

    // Form submissions
    $('client-form').addEventListener('submit', handleClientSubmit);
    $('project-form').addEventListener('submit', handleProjectSubmit);
    $('invoice-form').addEventListener('submit', handleInvoiceSubmit);

    // Live budget hint and automatic due date update (Issue Date + 14 days)
    $('invoice-project').addEventListener('change', updateInvoiceBudgetHint);
    $('invoice-amount').addEventListener('input', updateInvoiceBudgetHint);
    $('invoice-issue-date').addEventListener('change', function (e) {
      if (isValidISODate(e.target.value)) {
        $('invoice-due-date').value = addDays(e.target.value, 14);
      }
    });

    // Print invoice button
    $('print-trigger-btn').addEventListener('click', function () {
      window.print();
    });

    // Confirm dialog button
    $('confirm-ok-btn').addEventListener('click', function () {
      var cb = state.confirmCallback;
      closeModal('confirm-modal');
      if (typeof cb === 'function') {
        cb();
      }
    });
  }

  function init() {
    state.data = loadData();
    applyTheme(loadTheme());
    $('header-date').textContent = formatFullDate(new Date());
    initEventListeners();
    navigateTo('dashboard');
    renderAll();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  // Export pure helpers safely for automated Node.js unit tests (ignored in browsers).
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      escapeHtml: escapeHtml,
      formatMoney: formatMoney,
      toISODate: toISODate,
      isValidISODate: isValidISODate,
      addDays: addDays,
      formatDate: formatDate,
      sortItems: sortItems,
      paginateItems: paginateItems,
      escapeCsvCell: escapeCsvCell,
      buildCsv: buildCsv,
      createSampleData: createSampleData,
      getInvoiceStatus: getInvoiceStatus,
      isProjectLate: isProjectLate,
      computeNextInvoiceSeq: computeNextInvoiceSeq,
      formatInvoiceNumber: formatInvoiceNumber,
      getProjectBillingSummary: getProjectBillingSummary,
      getClientSummary: getClientSummary,
      getClientCascadeCounts: getClientCascadeCounts,
      getProjectCascadeCounts: getProjectCascadeCounts,
      getDashboardMetrics: getDashboardMetrics,
      validateClient: validateClient,
      validateProject: validateProject,
      validateInvoice: validateInvoice,
      validateBackupData: validateBackupData,
    };
  }
})();
