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
  const [showAboutModal, setShowAboutModal] = useState(false);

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
      // إرسال الرسالة لـ API
      await axios.post(`${API}/support/messages`, {
        name: supportForm.name,
        email: supportForm.email,
        message: supportForm.message
      });
      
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
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-blue-600 to-blue-800 py-12 px-4 sm:px-6 lg:px-8 relative">
      {/* أزرار عائمة */}
      <div className="fixed bottom-8 right-8 z-50 flex flex-col gap-4">
        {/* زر نبذة عن الشركة */}
        <button
          onClick={() => setShowAboutModal(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white rounded-full p-4 shadow-2xl transition-all hover:scale-110 flex items-center gap-2 group"
          title="نبذة عن الشركة"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
          <span className="hidden group-hover:block text-sm font-medium whitespace-nowrap">نبذة عن الشركة</span>
        </button>
        
        {/* زر الدعم */}
        <button
          onClick={() => setShowSupportModal(true)}
          className="bg-green-500 hover:bg-green-600 text-white rounded-full p-4 shadow-2xl transition-all hover:scale-110 flex items-center gap-2 group"
          title="تواصل مع الدعم"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
          </svg>
          <span className="hidden group-hover:block text-sm font-medium">الدعم</span>
        </button>
      </div>

      <div className="max-w-4xl w-full flex bg-white rounded-2xl shadow-2xl overflow-hidden mb-8">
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

      {/* Footer بالتفاصيل */}
      <div className="max-w-4xl w-full mt-6 bg-gradient-to-r from-blue-700 to-blue-900 rounded-lg shadow-lg p-6 text-white">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 text-sm">
          <div className="text-center md:text-right">
            <p className="font-bold text-base mb-1">تم إنشاء هذه المنصة بواسطة</p>
            <p className="text-lg font-bold">م/ محمود محمد هارون</p>
            <p className="text-blue-200">مهندس نظم المعلومات</p>
          </div>
          
          <div className="h-12 w-px bg-blue-500 hidden md:block"></div>
          
          <div className="text-center md:text-left">
            <p className="text-2xl font-bold mb-1">© 2025</p>
            <p className="font-medium">جميع الحقوق محفوظة</p>
            <p className="text-blue-200 text-xs mt-1">نظام إدارة البلاغات المستلمة من WFM</p>
          </div>
        </div>
      </div>

      {/* Modal نبذة عن الشركة */}
      {showAboutModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full p-8 relative animate-fadeIn my-8">
            {/* زر الإغلاق */}
            <button
              onClick={() => setShowAboutModal(false)}
              className="absolute top-4 left-4 text-gray-400 hover:text-gray-600 transition"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            {/* العنوان مع أيقونة */}
            <div className="text-center mb-8">
              <div className="mx-auto w-20 h-20 bg-gradient-to-br from-blue-500 to-blue-700 rounded-full flex items-center justify-center mb-4 shadow-lg">
                <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
              </div>
              <h2 className="text-3xl font-bold text-gray-900 mb-2">شركة بيت الخبرة للاستشارات الهندسية</h2>
              <div className="w-24 h-1 bg-gradient-to-r from-blue-400 to-blue-600 mx-auto rounded-full"></div>
            </div>

            {/* المحتوى */}
            <div className="space-y-6 text-gray-700 max-h-96 overflow-y-auto px-2">
              {/* نبذة عامة */}
              <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl p-6 border-r-4 border-blue-500">
                <p className="text-base leading-relaxed text-gray-800">
                  شركة بيت الخبرة للاستشارات الهندسية هي شركة رائدة في تقديم الاستشارات الهندسية المتخصصة، حيث تلتزم بأعلى معايير الجودة والدقة في تنفيذ وإدارة المشاريع. نفخر بتعاوننا المثمر مع <span className="font-bold text-blue-700">شركة المياه الوطنية</span> لإنهاء المشاريع بكفاءة واحترافية، مع التركيز على الالتزام بالجداول الزمنية ومعايير السلامة الهندسية.
                </p>
              </div>

              {/* إدارة المشاريع */}
              <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
                <div className="flex items-center gap-3 mb-3">
                  <div className="bg-blue-100 rounded-lg p-2">
                    <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <h3 className="text-xl font-bold text-gray-900">إدارة المشاريع</h3>
                </div>
                <p className="text-base leading-relaxed">
                  يدير فريق المشاريع المحترف <span className="font-bold text-blue-700">المهندس أحمد عبيدات</span>، الذي يتميز بخبرته الواسعة في قيادة وتنسيق المشاريع المعقدة، وضمان تنفيذها وفق أعلى معايير الجودة.
                </p>
              </div>

              {/* منسق المشاريع */}
              <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
                <div className="flex items-center gap-3 mb-3">
                  <div className="bg-green-100 rounded-lg p-2">
                    <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                    </svg>
                  </div>
                  <h3 className="text-xl font-bold text-gray-900">منسق المشاريع</h3>
                </div>
                <p className="text-base leading-relaxed">
                  يعمل إلى جانبه <span className="font-bold text-green-700">الأستاذ أحمد حافظ</span>، منسق المشاريع، وهو متخصص في إدارة وتنسيق جميع جوانب المشروع بدقة واحترافية لضمان سير العمل بسلاسة وفعالية.
                </p>
              </div>

              {/* فريق العمل */}
              <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-xl p-6 border-r-4 border-gray-400">
                <div className="flex items-center gap-3 mb-3">
                  <div className="bg-gray-200 rounded-lg p-2">
                    <svg className="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                  </div>
                  <h3 className="text-xl font-bold text-gray-900">فريق العمل</h3>
                </div>
                <p className="text-base leading-relaxed">
                  يتكون فريق بيت الخبرة من مجموعة من المهندسين والاستشاريين المؤهلين، الذين يسعون دائمًا لتقديم حلول مبتكرة ومتكاملة في جميع مراحل المشروع، مع الحرص على التواصل المستمر مع شركائنا لضمان نجاح كل مشروع.
                </p>
              </div>
            </div>

            {/* زر الإغلاق في الأسفل */}
            <div className="mt-6 text-center">
              <button
                onClick={() => setShowAboutModal(false)}
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-8 rounded-lg transition shadow-md hover:shadow-lg"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal الدعم */}
      {showSupportModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-11/12 sm:w-3/4 md:w-1/2 lg:max-w-md p-6 sm:p-8 relative animate-fadeIn">
            {/* زر الإغلاق */}
            <button
              onClick={() => setShowSupportModal(false)}
              className="absolute top-4 left-4 text-gray-400 hover:text-gray-600 transition"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            {supportSuccess ? (
              <div className="text-center py-8">
                <div className="mx-auto w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
                  <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h3 className="text-2xl font-bold text-gray-900 mb-2">تم الإرسال بنجاح!</h3>
                <p className="text-gray-600">سنتواصل معك في أقرب وقت ممكن</p>
              </div>
            ) : (
              <>
                <div className="text-center mb-6">
                  <div className="mx-auto w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
                    <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
                    </svg>
                  </div>
                  <h3 className="text-2xl font-bold text-gray-900 mb-2">تواصل مع الدعم</h3>
                  <p className="text-gray-600 text-sm">لديك مشكلة؟ أرسل لنا رسالة وسنساعدك</p>
                </div>

                <form onSubmit={handleSupportSubmit} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">الاسم</label>
                    <input
                      type="text"
                      required
                      value={supportForm.name}
                      onChange={(e) => setSupportForm({...supportForm, name: e.target.value})}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                      placeholder="أدخل اسمك"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">البريد الإلكتروني</label>
                    <input
                      type="email"
                      required
                      value={supportForm.email}
                      onChange={(e) => setSupportForm({...supportForm, email: e.target.value})}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                      placeholder="example@email.com"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">الرسالة</label>
                    <textarea
                      required
                      rows={4}
                      value={supportForm.message}
                      onChange={(e) => setSupportForm({...supportForm, message: e.target.value})}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
                      placeholder="اشرح المشكلة بالتفصيل..."
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={supportLoading}
                    className="w-full bg-green-500 hover:bg-green-600 text-white font-medium py-3 rounded-lg transition disabled:opacity-50"
                  >
                    {supportLoading ? 'جارِ الإرسال...' : 'إرسال الرسالة'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default Login;
