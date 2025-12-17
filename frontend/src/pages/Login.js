import React, { useState } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function Login({ onLogin }) {
  const { t } = useTranslation();
  const [formData, setFormData] = useState({
    username: '',
    password: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [supportForm, setSupportForm] = useState({
    name: '',
    email: '',
    message: ''
  });
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportSuccess, setSupportSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await axios.post(`${API}/auth/login`, {
        username: formData.username,
        password: formData.password
      });
      onLogin(response.data.access_token, response.data.user);
    } catch (err) {
      setError(err.response?.data?.detail || t('login.invalidCredentials'));
    } finally {
      setLoading(false);
    }
  };

  const handleSupportSubmit = async (e) => {
    e.preventDefault();
    setSupportLoading(true);
    
    try {
      // هنا يمكنك إرسال البيانات للـ backend أو خدمة email
      // في الوقت الحالي، سنعرض رسالة نجاح فقط
      await new Promise(resolve => setTimeout(resolve, 1000)); // محاكاة API call
      
      setSupportSuccess(true);
      setTimeout(() => {
        setShowSupportModal(false);
        setSupportSuccess(false);
        setSupportForm({ name: '', email: '', message: '' });
      }, 2000);
    } catch (err) {
      alert('حدث خطأ في إرسال الرسالة. يرجى المحاولة مرة أخرى.');
    } finally {
      setSupportLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-600 to-blue-800 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl w-full flex bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Right Side - Form */}
        <div className="w-full md:w-1/2 p-10">
          <div className="mb-8">
            <h2 className="text-3xl font-extrabold text-gray-900 mb-2">
              {t('login.title')}
            </h2>
            <p className="text-sm text-gray-600">
              {t('header.title')}
            </p>
          </div>
          <form className="space-y-6" onSubmit={handleSubmit}>
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            )}
            <div className="space-y-5">
              <div>
                <label htmlFor="username" className="block text-sm font-medium text-gray-700 mb-2">
                  {t('login.username')}
                </label>
                <input
                  id="username"
                  name="username"
                  type="text"
                  required
                  className="appearance-none block w-full px-4 py-3 border border-gray-300 rounded-lg placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  placeholder={t('login.username')}
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                  {t('login.password')}
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  className="appearance-none block w-full px-4 py-3 border border-gray-300 rounded-lg placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  placeholder={t('login.password')}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center py-3 px-4 border border-transparent text-base font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md hover:shadow-lg"
            >
              {loading ? t('common.loading') : t('login.loginButton')}
            </button>
          </form>
        </div>
        
        {/* Left Side - Branding */}
        <div className="hidden md:block md:w-1/2 bg-gradient-to-br from-blue-600 to-blue-800 p-10 text-white relative overflow-hidden">
          <div className="relative z-10 h-full flex flex-col justify-center">
            {/* Handshake Icon at Top */}
            <div className="absolute -top-24 left-1/2 transform -translate-x-1/2 text-center z-20">
              <div className="bg-gradient-to-br from-white/35 to-white/25 backdrop-blur-md rounded-full p-8 shadow-2xl inline-block border-4 border-white/60">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-20 w-20 text-white drop-shadow-2xl" viewBox="0 0 640 512" fill="currentColor">
                  <path d="M323.4 85.2l-96.8 78.4c-16.1 13-19.2 36.4-7 53.1c12.9 17.8 38 21.3 55.3 7.8l99.3-77.2c7-5.4 17-4.2 22.5 2.8s4.2 17-2.8 22.5l-20.9 16.2L550.2 352H592c26.5 0 48-21.5 48-48V176c0-26.5-21.5-48-48-48H516h-4-.7l-3.9-2.5L434.8 79c-15.3-9.8-33.2-15-51.4-15c-21.8 0-43 7.5-60 21.2zm22.8 124.4l-51.7 40.2C263 274.4 217.3 268 193.7 235.6c-22.2-30.5-16.6-73.1 12.7-96.8l83.2-67.3c-11.6-4.9-24.1-7.4-36.8-7.4C234 64 215.7 69.6 200 80l-72 48H48c-26.5 0-48 21.5-48 48V304c0 26.5 21.5 48 48 48H156.2l91.4 83.4c19.6 17.9 49.9 16.5 67.8-3.1c5.5-6.1 9.2-13.2 11.1-20.6l17 15.6c19.5 17.9 49.9 16.6 67.8-2.9c4.5-4.9 7.8-10.6 9.9-16.5c19.4 13 45.8 10.3 62.1-7.5c17.9-19.5 16.6-49.9-2.9-67.8l-134.2-123z"/>
                </svg>
              </div>
              <p className="text-white text-xl font-bold mt-3 drop-shadow-2xl tracking-wide">أهلاً وسهلاً بكم</p>
            </div>

            <div className="space-y-3 mt-28 px-4">
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-5 transform transition hover:scale-105">
                <img src="/bayt-alkhibra-logo.png" alt="بيت الخبرة" className="h-20 w-auto mx-auto mb-3" />
                <h3 className="text-lg font-bold text-center">شركة بيت الخبرة للإستشارات الهندسية</h3>
              </div>
              
              <div className="text-center py-1">
                <div className="flex items-center justify-center gap-2">
                  <div className="w-10 h-0.5 bg-white/50"></div>
                  <p className="text-base font-semibold">بالتعاون مع</p>
                  <div className="w-10 h-0.5 bg-white/50"></div>
                </div>
              </div>
              
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-5 transform transition hover:scale-105">
                <img src="/nwc-logo.png" alt="شركة المياة الوطنية" className="h-20 w-auto mx-auto mb-3" />
                <h3 className="text-lg font-bold text-center">شركة المياة الوطنية</h3>
              </div>
            </div>
          </div>
          
          {/* Decorative circles */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -mr-32 -mt-32"></div>
          <div className="absolute bottom-0 left-0 w-96 h-96 bg-white/5 rounded-full -ml-48 -mb-48"></div>
        </div>
      </div>
    </div>
  );
}

export default Login;
