/**
 * NEXUSDIST - Enterprise App Core Controller
 * Handles global navigation, authentication guards, theme management,
 * sidebar state, breadcrumbs, modal management, and live header status ribbon.
 */

'use strict';

class AppController {
  constructor() {
    this.currentUser = null;
    this.currentTheme = localStorage.getItem('nexusdist_theme') || 'dark';
    this.wsConnected = false;
    this.clusterHealth = 'HEALTHY';
  }

  async init() {
    this.applyTheme(this.currentTheme);
    this.setupNavigation();
    this.setupThemeToggle();
    this.checkAuthentication();
    this.bindGlobalEvents();
    this.initWebSocketRibbon();
    this.updateCurrentPageHighlight();
  }

  checkAuthentication() {
    const isAuthPage = window.location.pathname.endsWith('login.html') ||
                       window.location.pathname.endsWith('register.html') ||
                       window.location.pathname.endsWith('index.html') ||
                       window.location.pathname === '/' ||
                       window.location.pathname === '';

    const token = localStorage.getItem('nexusdist_access_token');
    const userStr = localStorage.getItem('nexusdist_user');

    if (userStr) {
      try {
        this.currentUser = JSON.parse(userStr);
        this.renderUserBadge();
      } catch (e) {
        this.currentUser = null;
      }
    }

    if (!token && !isAuthPage) {
      window.location.href = 'login.html';
    }
  }

  renderUserBadge() {
    const userBadgeEl = document.getElementById('header-user-badge');
    if (userBadgeEl && this.currentUser) {
      userBadgeEl.innerHTML = `
        <div class="user-profile-btn" onclick="App.toggleUserDropdown()">
          <div class="user-avatar">${(this.currentUser.fullName || this.currentUser.username || 'U').charAt(0).toUpperCase()}</div>
          <div class="user-info-text">
            <span class="user-name">${this.currentUser.fullName || this.currentUser.username}</span>
            <span class="user-role badge-role">${this.currentUser.role || 'USER'}</span>
          </div>
          <i class="icon-chevron-down"></i>
        </div>
      `;
    }
  }

  toggleUserDropdown() {
    const dropdown = document.getElementById('user-dropdown-menu');
    if (dropdown) {
      dropdown.classList.toggle('active');
    }
  }

  logout() {
    localStorage.removeItem('nexusdist_access_token');
    localStorage.removeItem('nexusdist_refresh_token');
    localStorage.removeItem('nexusdist_user');
    window.location.href = 'login.html';
  }

  applyTheme(theme) {
    this.currentTheme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('nexusdist_theme', theme);

    const themeToggleBtn = document.getElementById('theme-toggle-btn');
    if (themeToggleBtn) {
      themeToggleBtn.innerHTML = theme === 'dark' ? '☀️ Light' : '🌙 Dark';
    }
  }

  toggleTheme() {
    const newTheme = this.currentTheme === 'dark' ? 'light' : 'dark';
    this.applyTheme(newTheme);
  }

  setupThemeToggle() {
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) {
      btn.addEventListener('click', () => this.toggleTheme());
    }
  }

  setupNavigation() {
    const sidebarToggle = document.getElementById('sidebar-toggle-btn');
    const sidebar = document.querySelector('.app-sidebar');
    if (sidebarToggle && sidebar) {
      sidebarToggle.addEventListener('click', () => {
        sidebar.classList.toggle('collapsed');
      });
    }
  }

  updateCurrentPageHighlight() {
    const currentPath = window.location.pathname.split('/').pop() || 'index.html';
    const navLinks = document.querySelectorAll('.sidebar-nav a');
    navLinks.forEach(link => {
      const href = link.getAttribute('href');
      if (href === currentPath || (currentPath === '' && href === 'dashboard.html')) {
        link.parentElement.classList.add('active');
      } else {
        link.parentElement.classList.remove('active');
      }
    });
  }

  initWebSocketRibbon() {
    if (typeof WSClient !== 'undefined') {
      WSClient.on('connect', () => {
        this.wsConnected = true;
        this.updateStatusRibbon('ONLINE', 'CONNECTED');
      });

      WSClient.on('disconnect', () => {
        this.wsConnected = false;
        this.updateStatusRibbon('WARNING', 'RECONNECTING');
      });

      WSClient.on('metrics:snapshot', (data) => {
        if (data.clusterHealth) {
          this.clusterHealth = data.clusterHealth;
        }
      });
    }
  }

  updateStatusRibbon(status, text) {
    const ribbonEl = document.getElementById('cluster-status-indicator');
    if (ribbonEl) {
      ribbonEl.className = `status-dot dot-${status.toLowerCase()}`;
      const textEl = document.getElementById('cluster-status-text');
      if (textEl) textEl.textContent = text || status;
    }
  }

  bindGlobalEvents() {
    // Close dropdowns on outside click
    document.addEventListener('click', (e) => {
      const userDropdown = document.getElementById('user-dropdown-menu');
      const userBtn = document.querySelector('.user-profile-btn');
      if (userDropdown && userDropdown.classList.contains('active')) {
        if (!userDropdown.contains(e.target) && (!userBtn || !userBtn.contains(e.target))) {
          userDropdown.classList.remove('active');
        }
      }
    });
  }

  openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('active');
      document.body.classList.add('modal-open');
    }
  }

  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('active');
      document.body.classList.remove('modal-open');
    }
  }
}

const App = new AppController();
document.addEventListener('DOMContentLoaded', () => App.init());
