import React, { useState } from 'react';
import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function Login({ onLogin }) {
  const [formData, setFormData] = useState({
    username: '',
    password: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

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
      setError(err.response?.data?.detail || 'حدث خطأ في العملية');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-600 to-blue-800 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl w-full flex bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Right Side - Form */}
        <div className="w-full md:w-1/2 p-10">
          <div className="mb-8">
            <h2 className="text-3xl font-extrabold text-gray-900 mb-2">
              تسجيل الدخول
            </h2>
            <p className="text-sm text-gray-600">
              نظام إدارة البلاغات المستلمة من WFM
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
                  اسم المستخدم
                </label>
                <input
                  id="username"
                  name="username"
                  type="text"
                  required
                  className="appearance-none block w-full px-4 py-3 border border-gray-300 rounded-lg placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  placeholder="أدخل اسم المستخدم"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                  كلمة المرور
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  className="appearance-none block w-full px-4 py-3 border border-gray-300 rounded-lg placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  placeholder="أدخل كلمة المرور"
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
              تسجيل الدخول
            </button>
          </form>
        </div>
        
        {/* Left Side - Branding */}
        <div className="hidden md:block md:w-1/2 bg-gradient-to-br from-blue-600 to-blue-800 p-10 text-white relative overflow-hidden">
          <div className="relative z-10 h-full flex flex-col justify-center">
            {/* Handshake Icon at Top */}
            <div className="absolute top-6 left-1/2 transform -translate-x-1/2">
              <div className="bg-white/20 backdrop-blur-sm rounded-full p-4 shadow-lg">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-14 w-14 text-white" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M11.5 21.5v-3.5h-2c-1.4 0-2.5-1.1-2.5-2.5v-2.5c0-.8.7-1.5 1.5-1.5h.5l-3-3c-.6-.6-.6-1.5 0-2.1l2.5-2.5c.6-.6 1.5-.6 2.1 0l3 3h.4v-.5c0-.8.7-1.5 1.5-1.5h2.5c1.4 0 2.5 1.1 2.5 2.5v2h3.5m-5 10v-3.5h2c1.4 0 2.5-1.1 2.5-2.5v-2.5c0-.8-.7-1.5-1.5-1.5h-.5l3-3c.6-.6.6-1.5 0-2.1l-2.5-2.5c-.6-.6-1.5-.6-2.1 0l-3 3h-.4v-.5c0-.8-.7-1.5-1.5-1.5h-2.5c-1.4 0-2.5 1.1-2.5 2.5v2h-3.5" />
                </svg>
              </div>
              <p className="text-center mt-2 text-sm font-semibold">أهلاً وسهلاً</p>
            </div>

            <div className="space-y-4 mt-12">
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-5">
                <img src="/nwc-logo.png" alt="شركة المياة الوطنية" className="h-20 w-auto mx-auto mb-3" />
                <h3 className="text-lg font-bold text-center">شركة المياة الوطنية</h3>
              </div>
              
              <div className="text-center py-2">
                <div className="w-12 h-0.5 bg-white/50 mx-auto mb-2"></div>
                <p className="text-base font-semibold">بالتعاون مع</p>
                <div className="w-12 h-0.5 bg-white/50 mx-auto mt-2"></div>
              </div>
              
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-5">
                <img src="/bayt-alkhibra-logo.png" alt="بيت الخبرة" className="h-20 w-auto mx-auto mb-3" />
                <h3 className="text-lg font-bold text-center">بيت الخبرة للإستشارات الهندسية</h3>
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
