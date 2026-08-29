/**
 * NEXUSDIST Frontend Authentication & User Session Manager
 */

class AuthManager {
  constructor() {
    this.user = this.getStoredUser();
    this.token = localStorage.getItem('nexusdist_access_token');
  }

  getStoredUser() {
    try {
      const u = localStorage.getItem('nexusdist_user');
      return u ? JSON.parse(u) : null;
    } catch {
      return null;
    }
  }

  isAuthenticated() {
    return Boolean(this.token && this.user);
  }

  hasRole(role) {
    if (!this.user) return false;
    return this.user.role === role.toUpperCase();
  }

  async login(emailOrUsername, password) {
    const data = await window.api.post('/api/auth/login', { emailOrUsername, password });
    this.token = data.accessToken;
    this.user = data.user;

    localStorage.setItem('nexusdist_access_token', this.token);
    localStorage.setItem('nexusdist_refresh_token', data.refreshToken);
    localStorage.setItem('nexusdist_user', JSON.stringify(this.user));

    Utils.showToast(`Welcome back, ${this.user.fullName}!`, 'success');
    return this.user;
  }

  async register(registrationData) {
    const data = await window.api.post('/api/auth/register', registrationData);
    this.token = data.accessToken;
    this.user = data.user;

    localStorage.setItem('nexusdist_access_token', this.token);
    localStorage.setItem('nexusdist_refresh_token', data.refreshToken);
    localStorage.setItem('nexusdist_user', JSON.stringify(this.user));

    Utils.showToast('Registration successful!', 'success');
    return this.user;
  }

  async logout() {
    try {
      await window.api.post('/api/auth/logout', {});
    } catch {}

    localStorage.removeItem('nexusdist_access_token');
    localStorage.removeItem('nexusdist_refresh_token');
    localStorage.removeItem('nexusdist_user');

    this.token = null;
    this.user = null;
    window.location.href = 'login.html';
  }

  requireAuth() {
    const isPublicPage = ['index.html', 'login.html', 'register.html'].some(p => window.location.pathname.endsWith(p)) || window.location.pathname === '/' || window.location.pathname === '';
    if (!this.isAuthenticated() && !isPublicPage) {
      window.location.href = 'login.html';
    }
  }
}

window.auth = new AuthManager();
