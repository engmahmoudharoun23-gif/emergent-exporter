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
      {/* Background Logos Watermark */}
      <div className="absolute inset-0 flex items-center justify-between px-20 pointer-events-none opacity-10">
        <img src="/bayt-alkhibra-logo.png" alt="بيت الخبرة" className="h-64 w-auto" />
        <img src="/nwc-logo.png" alt="شركة المياة الوطنية" className="h-64 w-auto" />
      </div>
      
      <div className="max-w-4xl w-full flex bg-white rounded-2xl shadow-2xl overflow-hidden relative z-10">
        {/* Right Side - Form */}
        <div className="w-full md:w-1/2 p-10">
          <div className="mb-8">
            <h2 className="text-3xl font-extrabold text-gray-900 mb-2">
              تسجيل الدخول
            </h2>
            <p className="text-sm text-gray-600">
              نظام إدارة البلاغات المستلمة على WFM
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
              {loading ? 'جاري المعالجة...' : 'تسجيل الدخول'}
            </button>
          </form>
        </div>
        
        {/* Left Side - Branding */}
        <div className="hidden md:block md:w-1/2 bg-gradient-to-br from-blue-600 to-blue-800 p-10 text-white relative overflow-hidden">
          <div className="relative z-10 h-full flex flex-col justify-center">
            <div className="space-y-8">
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-6">
                <img src="/nwc-logo.png" alt="شركة المياة الوطنية" className="h-24 w-auto mx-auto mb-4" />
                <h3 className="text-xl font-bold text-center">شركة المياة الوطنية</h3>
              </div>
              
              <div className="text-center">
                <div className="w-16 h-1 bg-white/50 mx-auto mb-4"></div>
                <p className="text-lg font-semibold">بالتعاون مع</p>
                <div className="w-16 h-1 bg-white/50 mx-auto mt-4"></div>
              </div>
              
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-6">
                <img src="/bayt-alkhibra-logo.png" alt="بيت الخبرة" className="h-24 w-auto mx-auto mb-4" />
                <h3 className="text-xl font-bold text-center">بيت الخبرة للإستشارات الهندسية</h3>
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
