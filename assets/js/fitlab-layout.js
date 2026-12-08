/**
 * FITLAB MEAL PREP - RBAC ROUTE GUARD & SHARED UI CHROME
 * Bảo vệ phân quyền 4 vai trò (Member, Kitchen, Counter, Admin) & render thanh điều hướng đồng nhất
 */
(function (global) {
  'use strict';

  function getRootPrefix() {
    const path = window.location.pathname.replace(/\\/g, '/');
    if (path.includes('/modules/')) return '../../';
    return './';
  }

  function showToast(msg, type = 'success') {
    let container = document.getElementById('fitlabToastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'fitlabToastContainer';
      container.className = 'fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm';
      document.body.appendChild(container);
    }
    const colors = {
      success: 'bg-emerald-900 border-emerald-500 text-white',
      error: 'bg-rose-950 border-rose-500 text-rose-100',
      warning: 'bg-amber-500 border-amber-300 text-slate-950',
      info: 'bg-slate-900 border-slate-600 text-white'
    };
    const icons = {
      success: 'fa-circle-check text-emerald-400',
      error: 'fa-triangle-exclamation text-rose-400',
      warning: 'fa-bell text-slate-950',
      info: 'fa-circle-info text-sky-400'
    };
    const toast = document.createElement('div');
    toast.className = `${colors[type] || colors.info} border px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold flex items-center space-x-2.5 transition-all duration-300`;
    toast.innerHTML = `<i class="fa-solid ${icons[type] || icons.info} text-base"></i><span>${FitLabConst.escapeHtml(msg)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  const FitLabUI = {
    showToast,

    /**
     * Kiểm tra phân quyền RBAC trên từng trang.
     * Nếu chưa đăng nhập hoặc sai vai trò -> chặn truy cập trái phép.
     */
    requireRole(allowedRoles) {
      const session = FitLabStore.getSession();
      const root = getRootPrefix();

      if (!session || !session.user) {
        this._renderBlockedScreen(
          'Yêu cầu đăng nhập hệ thống',
          'Vui lòng đăng nhập tài khoản FitLab để truy cập phân hệ này.',
          root + 'modules/1_auth/login.html',
          'Đi tới Trang Đăng Nhập'
        );
        return null;
      }

      if (!allowedRoles.includes(session.user.role)) {
        const homePath = root + (FitLabConst.ROLE_HOME[session.user.role] || 'index.html');
        this._renderBlockedScreen(
          'Không có quyền truy cập',
          `Tài khoản "${session.user.name}" (${FitLabConst.ROLE_LABELS[session.user.role]}) không có quyền truy cập khu vực này.`,
          homePath,
          'Quay về trang làm việc của bạn'
        );
        return null;
      }
      return session;
    },

    _renderBlockedScreen(title, message, targetUrl, btnText) {
      document.body.innerHTML = `
        <div class="min-h-screen bg-stone-100 flex items-center justify-center p-4 font-sans">
          <div class="max-w-md w-full bg-white rounded-3xl shadow-xl border border-stone-200 p-8 text-center space-y-4">
            <div class="w-16 h-16 mx-auto rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center text-3xl">
              <i class="fa-solid fa-shield-halved"></i>
            </div>
            <h1 class="text-xl font-extrabold text-stone-900">${FitLabConst.escapeHtml(title)}</h1>
            <p class="text-sm text-stone-600 leading-relaxed">${FitLabConst.escapeHtml(message)}</p>
            <div class="pt-2 flex flex-col gap-2">
              <a href="${targetUrl}" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl text-sm transition shadow">
                ${FitLabConst.escapeHtml(btnText)}
              </a>
              <button onclick="FitLabStore.logout(); window.location.href='${getRootPrefix()}modules/1_auth/login.html';" class="w-full bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold py-2.5 rounded-xl text-xs transition">
                Đăng xuất & Đổi tài khoản khác
              </button>
            </div>
          </div>
        </div>
      `;
    },

    renderMemberNav(activePage, user) {
      const root = getRootPrefix();
      const links = [
        { id: 'inbody', href: 'inbody_allergy.html', icon: 'fa-heart-pulse', label: 'Dashboard & InBody' },
        { id: 'swap', href: 'menu_swap.html', icon: 'fa-utensils', label: 'Thực đơn & Đổi món' },
        { id: 'calendar', href: 'preorder_calendar.html', icon: 'fa-calendar-days', label: 'Đặt lịch' },
        { id: 'qr', href: 'order_qr_status.html', icon: 'fa-qrcode', label: 'Tiến độ' }
      ];

      const navHtml = `
        <header class="bg-emerald-950 text-white shadow-lg sticky top-0 z-40 border-b border-emerald-800/80">
          <div class="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
            <div class="flex items-center space-x-3">
              <a href="${root}index.html" class="flex items-center space-x-2.5 group">
                <img src="${root}assets/img/fitlab-logo-icon.png" alt="FitLab Logo" class="w-9 h-9 bg-white p-1 rounded-xl shadow object-contain">
                <div class="leading-tight">
                  <div class="font-extrabold tracking-tight text-sm md:text-base">FITLAB MEAL PREP</div>
                  <div class="text-[10px] text-emerald-300 hidden sm:block">Cổng Dinh Dưỡng Hội Viên</div>
                </div>
              </a>
            </div>

            <nav class="hidden lg:flex items-center space-x-1 text-xs">
              ${links.map(l => `
                <a href="${l.href}" class="${activePage === l.id ? 'bg-emerald-700 text-white font-bold shadow-sm' : 'text-emerald-200 hover:bg-emerald-900'} px-3.5 py-2 rounded-xl transition flex items-center space-x-1.5">
                  <i class="fa-solid ${l.icon}"></i>
                  <span>${l.label}</span>
                </a>
              `).join('')}
            </nav>

            <div class="flex items-center space-x-2.5">
              <div class="hidden sm:flex items-center bg-emerald-900/90 border border-emerald-700/60 px-3 py-1.5 rounded-xl text-xs">
                <span class="text-emerald-300 mr-1.5">Suất ăn còn:</span>
                <span id="navMemberCredits" class="font-black text-amber-300 font-mono">${user.remainingCredits ?? 0}</span>
              </div>
              <button onclick="FitLabUI.openProfileModal()" class="flex items-center space-x-2 bg-emerald-900 hover:bg-emerald-800 px-3 py-1.5 rounded-xl text-xs transition border border-emerald-800">
                <i class="fa-solid fa-user-gear text-emerald-300"></i>
                <span class="hidden md:inline font-semibold max-w-[120px] truncate">${FitLabConst.escapeHtml(user.name)}</span>
              </button>
              <button onclick="FitLabUI.handleLogout()" class="p-2 bg-emerald-900 hover:bg-rose-700 text-emerald-200 hover:text-white rounded-xl transition" title="Đăng xuất">
                <i class="fa-solid fa-right-from-bracket text-xs"></i>
              </button>
              <button onclick="document.getElementById('mobileMemberNav').classList.toggle('hidden')" class="lg:hidden p-2 bg-emerald-900 rounded-xl text-emerald-200">
                <i class="fa-solid fa-bars"></i>
              </button>
            </div>
          </div>
          <!-- Mobile Bottom/Drawer Nav -->
          <div id="mobileMemberNav" class="hidden lg:hidden bg-emerald-900 border-t border-emerald-800 px-4 py-2 grid grid-cols-2 gap-1.5 text-xs">
            ${links.map(l => `
              <a href="${l.href}" class="${activePage === l.id ? 'bg-emerald-700 text-white font-bold' : 'text-emerald-200'} px-3 py-2 rounded-lg flex items-center space-x-2">
                <i class="fa-solid ${l.icon}"></i>
                <span>${l.label}</span>
              </a>
            `).join('')}
          </div>
        </header>
      `;

      const slot = document.getElementById('portalNavSlot');
      if (slot) slot.innerHTML = navHtml;
      this._injectProfileModal(user);
      if (!this._memberCredSubscribed) {
        this._memberCredSubscribed = true;
        FitLabStore.subscribe(() => {
          const fresh = FitLabStore.getSession();
          const el = document.getElementById('navMemberCredits');
          if (fresh && el) el.innerText = fresh.user.remainingCredits ?? 0;
        });
      }
    },

    renderCounterNav(activePage, user) {
      const root = getRootPrefix();
      const isAdmin = user.role === 'admin';
      const navHtml = `
        <header class="bg-emerald-950 text-white shadow-lg sticky top-0 z-40 border-b border-emerald-800/80">
          <div class="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
            <div class="flex items-center space-x-3">
              <a href="${root}index.html" class="flex items-center space-x-2.5">
                <img src="${root}assets/img/fitlab-logo-icon.png" alt="FitLab Logo" class="w-9 h-9 bg-white p-1 rounded-xl shadow object-contain">
                <div>
                  <div class="font-extrabold tracking-tight text-sm md:text-base">FITLAB LOUNGE COUNTER</div>
                </div>
              </a>
            </div>
            <nav class="hidden md:flex items-center space-x-1.5 text-xs">
              ${isAdmin ? `
                <a href="${root}modules/5_admin_system/dish_recipe.html" class="bg-emerald-900 hover:bg-emerald-800 border border-emerald-700 text-amber-300 font-bold px-3.5 py-2 rounded-xl transition flex items-center space-x-1.5">
                  <i class="fa-solid fa-arrow-left"></i><span>Quay lại Admin</span>
                </a>
              ` : ''}
              <a href="handover_scan.html" class="${activePage === 'handover' ? 'bg-emerald-700 text-white font-bold shadow-sm' : 'text-emerald-200 hover:bg-emerald-900'} px-3.5 py-2 rounded-xl transition flex items-center space-x-1.5">
                <i class="fa-solid fa-qrcode"></i><span>Bàn giao & No-show</span>
              </a>
              <a href="package_topup.html" class="${activePage === 'topup' ? 'bg-emerald-700 text-white font-bold shadow-sm' : 'text-emerald-200 hover:bg-emerald-900'} px-3.5 py-2 rounded-xl transition flex items-center space-x-1.5">
                <i class="fa-solid fa-credit-card"></i><span>Bán gói & Liên kết thẻ</span>
              </a>
            </nav>
            <div class="flex items-center space-x-2 text-xs">
              <button onclick="FitLabUI.openProfileModal()" class="flex items-center space-x-1.5 bg-emerald-900 hover:bg-emerald-800 border border-emerald-800 px-3 py-1.5 rounded-xl transition">
                <i class="fa-solid fa-user-gear text-emerald-300"></i>
                <span class="hidden lg:inline text-emerald-100 font-medium max-w-[130px] truncate">${FitLabConst.escapeHtml(user.name)}</span>
              </button>
              <button onclick="FitLabUI.handleLogout()" class="px-3 py-1.5 bg-emerald-900 hover:bg-rose-700 border border-emerald-800 text-emerald-100 hover:text-white rounded-xl transition" title="Đăng xuất">
                <i class="fa-solid fa-right-from-bracket mr-1"></i><span class="hidden sm:inline">Đăng xuất</span>
              </button>
              <button onclick="document.getElementById('mobileCounterNav').classList.toggle('hidden')" class="md:hidden p-2 bg-emerald-900 rounded-xl text-emerald-200">
                <i class="fa-solid fa-bars"></i>
              </button>
            </div>
          </div>
          <div id="mobileCounterNav" class="hidden md:hidden bg-emerald-900 border-t border-emerald-800 px-4 py-2 grid grid-cols-2 gap-2 text-xs">
            <a href="handover_scan.html" class="${activePage === 'handover' ? 'bg-emerald-700 text-white font-bold' : 'text-emerald-200'} px-3 py-2 rounded-lg flex items-center space-x-1.5">
              <i class="fa-solid fa-qrcode"></i><span>Bàn giao & No-show</span>
            </a>
            <a href="package_topup.html" class="${activePage === 'topup' ? 'bg-emerald-700 text-white font-bold' : 'text-emerald-200'} px-3 py-2 rounded-lg flex items-center space-x-1.5">
              <i class="fa-solid fa-credit-card"></i><span>Bán gói & Thẻ</span>
            </a>
            ${isAdmin ? `
              <a href="${root}modules/5_admin_system/dish_recipe.html" class="col-span-2 bg-emerald-950 text-amber-300 font-bold px-3 py-2 rounded-lg flex items-center justify-center space-x-1.5">
                <i class="fa-solid fa-arrow-left"></i><span>Quay lại Admin</span>
              </a>
            ` : ''}
          </div>
        </header>
      `;
      const slot = document.getElementById('counterNavSlot');
      if (slot) slot.innerHTML = navHtml;
      this._injectProfileModal(user);
    },

    renderAdminShell(activePage, user) {
      const root = getRootPrefix();
      const isAdmin = user.role === 'admin';
      const allLinks = [
        { id: 'dish', href: 'dish_recipe.html', icon: 'fa-bowl-food', label: 'Thực đơn & Định lượng', roles: ['admin', 'coach'] },
        { id: 'macro', href: 'macro_config.html', icon: 'fa-sliders', label: 'Cấu hình BMR / PAL / Macro', roles: ['admin', 'coach'] },
        { id: 'reports', href: 'reports_lock.html', icon: 'fa-chart-line', label: 'Báo cáo & Khóa kỳ đối soát', roles: ['admin'] },
        { id: 'rbac', href: 'user_rbac_audit.html', icon: 'fa-shield-halved', label: 'Tài khoản & Nhật ký hệ thống', roles: ['admin'] }
      ];
      const links = allLinks.filter(l => l.roles.includes(user.role));

      const sidebarHtml = `
        <aside class="w-full lg:w-64 bg-slate-950 text-white shrink-0 flex flex-col justify-between border-r border-slate-800">
          <div>
            <div class="p-5 border-b border-slate-800 flex items-center justify-between">
              <a href="${root}index.html" class="flex items-center space-x-2.5">
                <img src="${root}assets/img/fitlab-logo-icon.png" alt="FitLab Logo" class="w-9 h-9 bg-white p-1 rounded-xl object-contain">
                <div>
                  <div class="font-extrabold text-sm tracking-tight">${isAdmin ? 'FITLAB ADMIN' : 'FITLAB COACH'}</div>
                  <div class="text-[10px] text-emerald-400">${isAdmin ? 'Quản trị Vận hành' : 'HLV & Dinh Dưỡng'}</div>
                </div>
              </a>
              <div class="flex items-center space-x-2 lg:hidden">
                <button onclick="FitLabUI.openProfileModal()" class="p-2 bg-slate-900 rounded-lg text-slate-300" title="Hồ sơ">
                  <i class="fa-solid fa-user-gear"></i>
                </button>
                <button onclick="document.getElementById('adminNavLinks').classList.toggle('hidden')" class="p-2 bg-slate-900 rounded-lg text-slate-300">
                  <i class="fa-solid fa-bars"></i>
                </button>
              </div>
            </div>
            <nav id="adminNavLinks" class="hidden lg:block p-3 space-y-1.5 text-xs">
              ${links.map(l => `
                <a href="${l.href}" class="${activePage === l.id ? 'bg-emerald-600 text-white font-bold shadow' : 'text-slate-300 hover:bg-slate-900'} flex items-center space-x-2.5 px-3.5 py-2.5 rounded-xl transition">
                  <i class="fa-solid ${l.icon} w-4 text-center"></i>
                  <span>${l.label}</span>
                </a>
              `).join('')}
              ${isAdmin ? `
                <div class="pt-4 mt-4 border-t border-slate-800 space-y-1">
                  <div class="px-3 text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-1">Truy cập nhanh</div>
                  <a href="${root}modules/3_kitchen_kds/kds_board.html" class="flex items-center space-x-2.5 px-3.5 py-2 rounded-xl text-amber-300 hover:bg-slate-900 transition">
                    <i class="fa-solid fa-fire-burner w-4 text-center"></i><span>Bảng Điều Phối Bếp</span>
                  </a>
                  <a href="${root}modules/4_counter_lounge/handover_scan.html" class="flex items-center space-x-2.5 px-3.5 py-2 rounded-xl text-sky-300 hover:bg-slate-900 transition">
                    <i class="fa-solid fa-bell-concierge w-4 text-center"></i><span>Quầy Lounge</span>
                  </a>
                </div>
              ` : ''}
            </nav>
          </div>
          <div class="hidden lg:block p-4 border-t border-slate-800 text-xs space-y-2">
            <div>
              <div class="font-bold text-white truncate">${FitLabConst.escapeHtml(user.name)}</div>
              <div class="text-[11px] text-slate-400 truncate">${FitLabConst.escapeHtml(user.email)}</div>
            </div>
            <button onclick="FitLabUI.openProfileModal()" class="w-full py-2 bg-slate-900 hover:bg-slate-800 text-emerald-300 rounded-xl transition font-semibold">
              <i class="fa-solid fa-user-gear mr-1.5"></i>Hồ sơ & Đổi mật khẩu
            </button>
            <button onclick="FitLabUI.handleLogout()" class="w-full py-2 bg-slate-900 hover:bg-rose-700 text-slate-300 hover:text-white rounded-xl transition font-semibold">
              <i class="fa-solid fa-right-from-bracket mr-1.5"></i>Đăng xuất
            </button>
          </div>
        </aside>
      `;

      const slot = document.getElementById('adminSidebarSlot');
      if (slot) slot.innerHTML = sidebarHtml;
      this._injectProfileModal(user);
    },

    _injectProfileModal(user) {
      if (document.getElementById('fitlabProfileModal')) return;
      const isMember = user.role === 'member';
      const modal = document.createElement('div');
      modal.id = 'fitlabProfileModal';
      modal.className = 'fixed inset-0 bg-black/60 backdrop-blur-sm z-50 hidden flex items-center justify-center p-4';
      modal.innerHTML = `
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4 max-h-[90vh] overflow-y-auto text-stone-800">
          <div class="flex justify-between items-center border-b border-stone-100 pb-3">
            <h3 class="font-bold text-stone-900 text-base flex items-center">
              <i class="fa-solid fa-id-card text-emerald-600 mr-2"></i>${isMember ? 'Hồ Sơ Cá Nhân & Thẻ Tập Gym' : 'Hồ Sơ Tài Khoản Nhân Sự'}
            </h3>
            <button onclick="document.getElementById('fitlabProfileModal').classList.add('hidden')" class="text-stone-400 hover:text-stone-700">
              <i class="fa-solid fa-xmark text-lg"></i>
            </button>
          </div>
          <form onsubmit="FitLabUI._submitProfile(event)" class="space-y-3 text-xs">
            <div>
              <label class="block font-bold text-stone-700 mb-1">Họ và tên</label>
              <input id="profName" type="text" required value="${FitLabConst.escapeHtml(user.name)}" class="w-full p-2.5 bg-stone-50 border border-stone-300 rounded-xl">
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-stone-700 mb-1">Số điện thoại</label>
                <input id="profPhone" type="tel" required value="${FitLabConst.escapeHtml(user.phone)}" class="w-full p-2.5 bg-stone-50 border border-stone-300 rounded-xl">
              </div>
              <div>
                <label class="block font-bold text-stone-700 mb-1">${isMember ? 'Mã hội viên' : 'Vai trò'}</label>
                <input type="text" disabled value="${FitLabConst.escapeHtml(isMember ? (user.memberCode || 'MEM-001') : (FitLabConst.ROLE_LABELS[user.role] || user.role))}" class="w-full p-2.5 bg-stone-100 border border-stone-200 rounded-xl font-mono text-stone-500">
              </div>
            </div>
            ${isMember ? `
              <div>
                <label class="block font-bold text-stone-700 mb-1">Liên kết mã thẻ tập gym FitLab</label>
                <input id="profGymCard" type="text" placeholder="Ví dụ: GYM-FIT-8899" value="${FitLabConst.escapeHtml(user.gymCardCode || '')}" class="w-full p-2.5 bg-stone-50 border border-stone-300 rounded-xl font-mono uppercase">
              </div>
            ` : ''}
            <button type="submit" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl transition">Lưu thông tin hồ sơ</button>
          </form>
          <div class="pt-3 border-t border-stone-100">
            <h4 class="font-bold text-stone-800 text-xs mb-2">Đổi mật khẩu tài khoản</h4>
            <form onsubmit="FitLabUI._submitChangePass(event)" class="space-y-2 text-xs">
              <input id="profOldPwd" type="password" required placeholder="Mật khẩu hiện tại" class="w-full p-2 bg-stone-50 border border-stone-300 rounded-xl">
              <input id="profNewPwd" type="password" required minlength="6" placeholder="Mật khẩu mới (≥ 6 ký tự)" class="w-full p-2 bg-stone-50 border border-stone-300 rounded-xl">
              <button type="submit" class="w-full bg-stone-800 hover:bg-stone-900 text-white font-bold py-2 rounded-xl transition">Cập nhật mật khẩu</button>
            </form>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    },

    openProfileModal() {
      const m = document.getElementById('fitlabProfileModal');
      if (m) m.classList.remove('hidden');
    },

    _submitProfile(e) {
      e.preventDefault();
      const s = FitLabStore.getSession();
      if (!s) return;
      const cardEl = document.getElementById('profGymCard');
      const res = FitLabStore.updateMemberProfile(s.user.id, {
        name: document.getElementById('profName').value,
        phone: document.getElementById('profPhone').value,
        gymCardCode: cardEl ? cardEl.value : undefined
      }, s.user);
      if (res.ok) {
        showToast('Đã cập nhật hồ sơ cá nhân!', 'success');
        document.getElementById('fitlabProfileModal').classList.add('hidden');
        setTimeout(() => window.location.reload(), 500);
      } else {
        showToast(res.message || 'Không thể cập nhật hồ sơ.', 'error');
      }
    },

    _submitChangePass(e) {
      e.preventDefault();
      const s = FitLabStore.getSession();
      if (!s) return;
      const oldPwd = document.getElementById('profOldPwd').value;
      const newPwd = document.getElementById('profNewPwd').value;
      const res = FitLabStore.changePassword(s.user.id, oldPwd, newPwd);
      if (!res.ok) {
        showToast(res.message, 'error');
        return;
      }
      showToast('Đổi mật khẩu thành công!', 'success');
      document.getElementById('profOldPwd').value = '';
      document.getElementById('profNewPwd').value = '';
    },

    handleLogout() {
      FitLabStore.logout();
      window.location.href = getRootPrefix() + 'modules/1_auth/login.html';
    }
  };

  global.FitLabUI = FitLabUI;
})(window);

