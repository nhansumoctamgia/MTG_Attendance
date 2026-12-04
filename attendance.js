// attendance.js - Toàn bộ logic cho các trang chấm công

const API_URL = 'https://script.google.com/macros/s/AKfycbz4ndlE46ikacgrWdhT-4PwQPDCh8JwSS_83PgM8LupiphixTDU9FdFMUdYkJGZXz_z/exec';

// ─── Utility ─────────────────────────────────────────────────────────────────

function getTodayISO() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatVND(num) {
  return new Intl.NumberFormat('vi-VN').format(Number(num) || 0) + ' ₫';
}

function parseVND(str) {
  const digits = String(str || '').replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

function formatNumber(val) {
  const num = Number(val) || 0;
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

// Chuyển YYYY-MM-DD hoặc chuỗi ngày bất kỳ → DD/MM/YYYY (thứ)
function formatVietnameseDate(dateInput) {
  if (!dateInput) return '';
  const raw = String(dateInput).trim();
  const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch.map(Number);
    const date = new Date(y, m - 1, d);
    const wd = !isNaN(date.getTime()) ? ` (${weekdays[date.getDay()]})` : '';
    return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}${wd}`;
  }

  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime())) {
    const d = String(parsed.getDate()).padStart(2, '0');
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const y = parsed.getFullYear();
    return `${d}/${m}/${y} (${weekdays[parsed.getDay()]})`;
  }

  return raw;
}

// Chuẩn hoá hiển thị MM/YYYY
function formatMonthYearDisplay(val) {
  if (!val) return '';
  const str = String(val).trim();
  const matchSlash = str.match(/^(\d{1,2})\/(\d{4})$/);
  if (matchSlash) return `${matchSlash[1].padStart(2, '0')}/${matchSlash[2]}`;
  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    return `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }
  return str;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getEl(id) {
  return document.getElementById(id);
}

// ─── Trang chấm công (index.html / dont.html / ...) ──────────────────────────

function initAttendancePage() {
  const el = {
    form: getEl('attendanceForm'),
    summaryBtn: getEl('summaryBtn'),
    employeeNameDisplay: getEl('employeeNameDisplay'),
    workDate: getEl('workDate'),
    loadingDateText: getEl('loadingDateText'),
    customWorkDaysGroup: getEl('customWorkDaysGroup'),
    customWorkDays: getEl('customWorkDays'),
    overtimeHours: getEl('overtimeHours'),
    projectName: getEl('projectName'),
    motorbikeKm: getEl('motorbikeKm'),
    carRide: getEl('carRide'),
    expenseAmount: getEl('expenseAmount'),
    note: getEl('note'),
    saveBtn: getEl('saveBtn'),
    statusBanner: getEl('statusBanner')
  };

  if (el.summaryBtn) {
    el.summaryBtn.addEventListener('click', () => {
      window.location.href = `summary.html?employee_name=${encodeURIComponent(window.EMPLOYEE_NAME)}`;
    });
  }

  function showStatus(type, message) {
    el.statusBanner.className = `status-banner ${type}`;
    el.statusBanner.textContent = message;
  }

  function hideStatus() {
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = '';
  }

  function getSelectedWorkType() {
    const checked = document.querySelector('input[name="workType"]:checked');
    return checked ? checked.value : 'Cả ngày';
  }

  function setWorkType(workType, workDays) {
    const radios = document.querySelectorAll('input[name="workType"]');
    let matched = false;
    radios.forEach((r) => {
      if (r.value === workType) { r.checked = true; matched = true; }
    });
    if (!matched) {
      const other = document.querySelector('input[name="workType"][value="Khác"]');
      if (other) other.checked = true;
    }
    if (getSelectedWorkType() === 'Khác') {
      el.customWorkDaysGroup.classList.remove('hidden');
      el.customWorkDays.value = workDays ?? 0;
    } else {
      el.customWorkDaysGroup.classList.add('hidden');
      el.customWorkDays.value = '';
    }
  }

  function calculateWorkDays() {
    const type = getSelectedWorkType();
    if (type === 'Cả ngày') return 1;
    if (type === 'Sáng' || type === 'Chiều') return 0.5;
    if (type === 'Trống việc' || type === 'Nghỉ') return 0;
    return Number(el.customWorkDays.value) || 0;
  }

  function resetToDefaultForm(dateVal) {
    el.workDate.value = dateVal;
    setWorkType('Cả ngày', 1);
    el.overtimeHours.value = 0;
    el.projectName.value = el.projectName.options[0]?.value || '';
    el.motorbikeKm.value = 0;
    el.carRide.checked = false;
    el.expenseAmount.value = formatVND(0);
    el.note.value = '';
  }

  function fillFormWithData(data) {
    setWorkType(data.work_type || 'Cả ngày', data.work_days);
    el.overtimeHours.value = data.overtime_hours ?? 0;
    if (data.project_name) {
      const exists = Array.from(el.projectName.options).some(o => o.value === data.project_name);
      if (!exists) {
        const opt = document.createElement('option');
        opt.value = opt.textContent = data.project_name;
        el.projectName.appendChild(opt);
      }
      el.projectName.value = data.project_name;
    } else {
      el.projectName.value = '';
    }
    el.motorbikeKm.value = data.motorbike_km ?? 0;
    el.carRide.checked = Number(data.car_ride) === 1 || data.car_ride === true;
    el.expenseAmount.value = formatVND(data.expense_amount ?? 0);
    el.note.value = data.note || '';
  }

  async function loadProjects() {
    try {
      const res = await fetch(`${API_URL}?action=getProjects`);
      const json = await res.json();
      el.projectName.innerHTML = '<option value="">-- Chọn công trình --</option>';
      if (json.status === 'success' && Array.isArray(json.data)) {
        json.data.forEach((name) => {
          const opt = document.createElement('option');
          opt.value = opt.textContent = name;
          el.projectName.appendChild(opt);
        });
      }
    } catch {
      el.projectName.innerHTML = '<option value="">-- Không tải được công trình --</option>';
    }
  }

  async function fetchAttendanceByDate() {
    const dateVal = el.workDate.value;
    if (!dateVal) return;

    el.loadingDateText.classList.remove('hidden');
    hideStatus();

    try {
      const url = `${API_URL}?action=getByDate&employee_name=${encodeURIComponent(window.EMPLOYEE_NAME)}&work_date=${encodeURIComponent(dateVal)}`;
      const json = await (await fetch(url)).json();
      if (json.status === 'success') {
        if (json.exists && json.data) {
          fillFormWithData(json.data);
          showStatus('success', `Đã tải dữ liệu chấm công ngày ${dateVal}.`);
        } else {
          resetToDefaultForm(dateVal);
        }
      } else {
        showStatus('error', json.message || 'Lỗi khi lấy dữ liệu ngày chấm.');
      }
    } catch {
      showStatus('error', 'Không kết nối được API khi tải dữ liệu ngày.');
    } finally {
      el.loadingDateText.classList.add('hidden');
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    hideStatus();

    const dateVal = el.workDate.value;
    const workType = getSelectedWorkType();
    const workDays = calculateWorkDays();

    if (!dateVal) {
      showStatus('error', 'Vui lòng chọn ngày chấm.');
      return;
    }
    if (workType === 'Khác' && (isNaN(workDays) || workDays < 0)) {
      showStatus('error', 'Vui lòng nhập số công hợp lệ cho mục Khác.');
      return;
    }

    const payload = {
      employee_name: window.EMPLOYEE_NAME,
      work_date: dateVal,
      work_type: workType,
      work_days: workDays,
      overtime_hours: Number(el.overtimeHours.value) || 0,
      project_name: el.projectName.value,
      motorbike_km: Number(el.motorbikeKm.value) || 0,
      car_ride: el.carRide.checked ? 1 : 0,
      expense_amount: parseVND(el.expenseAmount.value),
      note: el.note.value.trim()
    };

    el.saveBtn.disabled = true;
    el.saveBtn.textContent = 'Đang lưu...';

    try {
      const json = await (await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      })).json();
      if (json.status === 'success') {
        showStatus('success', json.message || 'Lưu chấm công thành công!');
      } else {
        showStatus('error', json.message || 'Lưu thất bại.');
      }
    } catch {
      showStatus('error', 'Lỗi kết nối khi gửi dữ liệu lên API.');
    } finally {
      el.saveBtn.disabled = false;
      el.saveBtn.textContent = 'Save';
    }
  }

  // Events
  document.querySelectorAll('input[name="workType"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (radio.value === 'Khác') {
        el.customWorkDaysGroup.classList.remove('hidden');
        if (!el.customWorkDays.value) el.customWorkDays.value = 0;
      } else {
        el.customWorkDaysGroup.classList.add('hidden');
      }
    });
  });

  el.workDate.addEventListener('change', fetchAttendanceByDate);
  el.expenseAmount.addEventListener('input', () => {
    el.expenseAmount.value = formatVND(parseVND(el.expenseAmount.value));
  });
  el.form.addEventListener('submit', handleSave);

  // Init
  (async function () {
    el.employeeNameDisplay.textContent = window.EMPLOYEE_NAME;
    el.workDate.value = getTodayISO();
    el.expenseAmount.value = formatVND(0);
    await loadProjects();
    await fetchAttendanceByDate();
  })();
}

// ─── Trang tổng hợp (summary.html) ───────────────────────────────────────────

function initSummaryPage() {
  const params = new URLSearchParams(window.location.search);
  const employeeName = (
    params.get('employee_name') ||
    localStorage.getItem('attendance_employee_name') ||
    ''
  ).trim();

  const el = {
    backBtn: getEl('backBtn'),
    employeeNameText: getEl('employeeNameText'),
    yearSelect: getEl('yearSelect'),
    loadingBox: getEl('loadingBox'),
    errorBox: getEl('errorBox'),
    emptyBox: getEl('emptyBox'),
    summaryTable: getEl('summaryTable'),
    summaryBody: getEl('summaryBody')
  };

  el.backBtn.addEventListener('click', () => {
    window.history.length > 1 ? window.history.back() : (window.location.href = 'index.html');
  });

  function initYearOptions() {
    const currentYear = new Date().getFullYear();
    [currentYear - 1, currentYear, currentYear + 1].forEach((y) => {
      const opt = document.createElement('option');
      opt.value = String(y);
      opt.textContent = `Năm ${y}`;
      if (y === currentYear) opt.selected = true;
      el.yearSelect.appendChild(opt);
    });
  }

  function showError(msg) {
    el.loadingBox.classList.add('hidden');
    el.summaryTable.classList.add('hidden');
    el.emptyBox.classList.add('hidden');
    el.errorBox.textContent = msg;
    el.errorBox.classList.remove('hidden');
  }

  async function loadMonthlySummary() {
    if (!employeeName) {
      showError('Không xác định được tên nhân viên. Vui lòng quay lại màn hình chấm công.');
      return;
    }

    const selectedYear = el.yearSelect.value;
    el.loadingBox.classList.remove('hidden');
    el.errorBox.classList.add('hidden');
    el.emptyBox.classList.add('hidden');
    el.summaryTable.classList.add('hidden');
    el.summaryBody.innerHTML = '';

    try {
      const url = `${API_URL}?action=getMonthlySummary&employee_name=${encodeURIComponent(employeeName)}&year=${encodeURIComponent(selectedYear)}`;
      const rawText = await (await fetch(url)).text();
      let json;
      try { json = JSON.parse(rawText); }
      catch { throw new Error('Phản hồi từ API không phải JSON hợp lệ.'); }

      el.loadingBox.classList.add('hidden');

      if (json.status !== 'success') {
        showError(json.message || 'Lỗi khi tải dữ liệu tổng hợp.');
        return;
      }

      const list = Array.isArray(json.data) ? json.data : [];
      if (list.length === 0) { el.emptyBox.classList.remove('hidden'); return; }

      list.forEach((row) => {
        const monthLabel = formatMonthYearDisplay(row.month_year);
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td class="month-cell">${monthLabel}</td>
          <td class="num">${formatNumber(row.total_work_days)}</td>
          <td class="num">${formatNumber(row.total_overtime_hours)} giờ</td>
        `;
        tr.addEventListener('click', () => {
          window.location.href = `detail.html?employee_name=${encodeURIComponent(employeeName)}&month_year=${encodeURIComponent(monthLabel)}`;
        });
        el.summaryBody.appendChild(tr);
      });

      el.summaryTable.classList.remove('hidden');
    } catch (err) {
      showError(`Không kết nối được tới API: ${err.message || err}`);
    }
  }

  el.yearSelect.addEventListener('change', loadMonthlySummary);

  el.employeeNameText.textContent = employeeName || 'Chưa xác định';
  initYearOptions();
  loadMonthlySummary();
}

// ─── Trang chi tiết tháng (detail.html) ──────────────────────────────────────

function initDetailPage() {
  const params = new URLSearchParams(window.location.search);
  const employeeName = (
    params.get('employee_name') ||
    localStorage.getItem('attendance_employee_name') ||
    ''
  ).trim();
  const monthYear = (params.get('month_year') || '').trim();

  const el = {
    backBtn: getEl('backBtn'),
    employeeNameText: getEl('employeeNameText'),
    monthYearBadge: getEl('monthYearBadge'),
    summaryStrip: getEl('summaryStrip'),
    sumWorkDays: getEl('sumWorkDays'),
    sumOvertime: getEl('sumOvertime'),
    sumTransport: getEl('sumTransport'),
    sumExpense: getEl('sumExpense'),
    loadingBox: getEl('loadingBox'),
    errorBox: getEl('errorBox'),
    emptyBox: getEl('emptyBox'),
    dayList: getEl('dayList')
  };

  el.backBtn.addEventListener('click', () => {
    const yearPart = monthYear.includes('/') ? monthYear.split('/')[1] : '';
    window.location.href = yearPart
      ? `summary.html?employee_name=${encodeURIComponent(employeeName)}&year=${encodeURIComponent(yearPart)}`
      : `summary.html?employee_name=${encodeURIComponent(employeeName)}`;
  });

  function showError(msg) {
    el.loadingBox.classList.add('hidden');
    el.summaryStrip.classList.add('hidden');
    el.dayList.classList.add('hidden');
    el.emptyBox.classList.add('hidden');
    el.errorBox.textContent = msg;
    el.errorBox.classList.remove('hidden');
  }

  function renderSummaryStrip(items) {
    let totalDays = 0, totalOt = 0, totalKm = 0, totalCar = 0, totalExp = 0;
    items.forEach((it) => {
      totalDays += Number(it.work_days) || 0;
      totalOt += Number(it.overtime_hours) || 0;
      totalKm += Number(it.motorbike_km) || 0;
      totalCar += Number(it.car_ride) ? 1 : 0;
      totalExp += Number(it.expense_amount) || 0;
    });
    el.sumWorkDays.textContent = `${formatNumber(totalDays)} công`;
    el.sumOvertime.textContent = `${formatNumber(totalOt)} giờ`;
    el.sumTransport.textContent = `${formatNumber(totalKm)} km · ${totalCar} lần`;
    el.sumExpense.textContent = formatVND(totalExp);
    el.summaryStrip.classList.remove('hidden');
  }

  async function loadMonthlyDetails() {
    if (!employeeName || !monthYear) {
      showError('Thiếu thông tin nhân viên hoặc tháng năm.');
      return;
    }

    el.loadingBox.classList.remove('hidden');
    el.errorBox.classList.add('hidden');
    el.emptyBox.classList.add('hidden');
    el.dayList.classList.add('hidden');
    el.summaryStrip.classList.add('hidden');
    el.dayList.innerHTML = '';

    try {
      const url = `${API_URL}?action=getMonthlyDetails&employee_name=${encodeURIComponent(employeeName)}&month_year=${encodeURIComponent(monthYear)}`;
      const json = JSON.parse(await (await fetch(url)).text());

      el.loadingBox.classList.add('hidden');

      if (json.status !== 'success') {
        showError(json.message || 'Lỗi khi tải chi tiết tháng.');
        return;
      }

      const list = Array.isArray(json.data) ? json.data : [];
      if (list.length === 0) { el.emptyBox.classList.remove('hidden'); return; }

      renderSummaryStrip(list);

      list.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'day-card';
        card.innerHTML = `
          <div class="day-top">
            <div class="day-date">${escapeHtml(formatVietnameseDate(item.work_date))}</div>
            <div class="day-type-pill">${escapeHtml(item.work_type || 'Cả ngày')} · ${formatNumber(item.work_days)} công</div>
          </div>
          <div class="day-metrics">
            <span>Tăng ca: <strong>${formatNumber(item.overtime_hours)}h</strong></span>
            <span>Xe máy: <strong>${formatNumber(item.motorbike_km)} km</strong></span>
            <span>Ô tô: <strong>${Number(item.car_ride) === 1 ? 'Có' : 'Không'}</strong></span>
            <span>Chi hộ: <strong>${formatVND(item.expense_amount)}</strong></span>
          </div>
          ${item.project_name ? `<div class="day-project">Công trình: <strong>${escapeHtml(item.project_name)}</strong></div>` : ''}
          ${item.note ? `<div class="day-note">Ghi chú: ${escapeHtml(item.note)}</div>` : ''}
        `;
        if (item.work_date) {
          card.addEventListener('click', () => {
            localStorage.setItem('attendance_edit_date', item.work_date);
            window.location.href = 'index.html';
          });
        }
        el.dayList.appendChild(card);
      });

      el.dayList.classList.remove('hidden');
    } catch (err) {
      showError(`Không kết nối được tới API: ${err.message || err}`);
    }
  }

  el.employeeNameText.textContent = employeeName || 'Chưa xác định';
  el.monthYearBadge.textContent = monthYear || '--/----';
  loadMonthlyDetails();
}

// ─── Router: tự nhận biết đang ở trang nào và khởi tạo đúng ─────────────────

(function router() {
  if (getEl('attendanceForm')) return initAttendancePage();
  if (getEl('summaryTable'))   return initSummaryPage();
  if (getEl('dayList'))        return initDetailPage();
})();
