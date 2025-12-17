import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import axios from 'axios';
import { useTranslation } from 'react-i18next';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function Layout({ children, user, onLogout }) {
  const { t, i18n } = useTranslation();
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false); // لإظهار dropdown الإشعارات
  const [governorateCounts, setGovernorateCounts] = useState([]); // البلاغات حسب المحافظة
  const location = useLocation();
  
  // تبديل اللغة
  const toggleLanguage = () => {
    const newLang = i18n.language === 'ar' ? 'en' : 'ar';
    i18n.changeLanguage(newLang);
    document.documentElement.dir = newLang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = newLang;
  };
  
  // تعيين اتجاه الصفحة عند التحميل
  useEffect(() => {
    const currentLang = i18n.language;
    document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = currentLang;
  }, [i18n.language]);

  const isActive = (path) => location.pathname === path;
  
  // جلب عدد البلاغات بانتظار المراجعة والتفاصيل حسب المحافظة
  useEffect(() => {
    const fetchPendingReview = async () => {
      try {
        const token = localStorage.getItem('token');
        
        // جلب العدد الإجمالي
        const countResponse = await axios.get(`${API}/reports/pending-review-count`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setPendingReviewCount(countResponse.data.count || 0);
        
        // جلب التفاصيل حسب المحافظة
        const govResponse = await axios.get(`${API}/reports/pending-review-by-governorate`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setGovernorateCounts(govResponse.data.data || []);
      } catch (error) {
        console.error('Error fetching pending review:', error);
      }
    };
    
    // جلب البيانات عند التحميل
    fetchPendingReview();
    
    // تحديث العدد كل دقيقة
    const interval = setInterval(fetchPendingReview, 60000);
    
    return () => clearInterval(interval);
  }, []);

  // التحقق من صلاحيات عرض المستخلصات
  // تظهر للجميع ما عدا المستوى الأخير (الذين لا يمكنهم إنشاء مستخدمين ولديهم محافظات محددة)
  const canViewExtracts = () => {
    // 1. Admin - دائماً يظهر
    if (user.role === 'admin') return true;
    
    // 2. أي مستخدم يمكنه إنشاء مستخدمين فرعيين - يظهر
    if (user.can_create_subusers === true) return true;
    
    // 3. المستوى الأخير فقط (لا يمكنه إنشاء مستخدمين ولديه محافظات محددة) - لا يظهر
    // الباقي يظهر
    if (user.can_create_subusers === false && user.governorates && user.governorates.length > 0) {
      return false;
    }
    
    // الجميع الآخرين يظهر لهم
    return true;
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header - Fully Responsive */}
      <header className="bg-gradient-to-r from-blue-600 to-blue-700 shadow-lg">
        <div className="mx-auto px-2 sm:px-4 lg:px-8">
          <div className="flex justify-between items-center py-2 sm:py-3 lg:py-4">
            {/* Right Side: Mobile Menu + Company Logos */}
            <div className="flex items-center gap-3">
              {/* Mobile Menu Button */}
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="lg:hidden text-white p-2 rounded-lg hover:bg-blue-700 transition-colors"
                aria-label="Toggle menu"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
              
              {/* Company Logos - Small on the right */}
              <div className="flex items-center gap-2">
                <div className="bg-white/10 backdrop-blur-sm rounded-lg p-1.5 border border-white/20">
                  <img src="/bayt-alkhibra-logo.png" alt="بيت الخبرة" className="h-10 w-auto" />
                </div>
                <div className="bg-white/10 backdrop-blur-sm rounded-lg p-1.5 border border-white/20">
                  <img src="/nwc-logo.png" alt="شركة المياة الوطنية" className="h-10 w-auto" />
                </div>
              </div>
            </div>

            {/* Center: Title with Handshake Icon */}
            <div className="flex-1 mx-2 sm:mx-4 text-center">
              <div className="flex items-center justify-center gap-2 mb-1">
                {/* Handshake Icon */}
                <div className="bg-white/20 backdrop-blur-sm rounded-full p-2 hidden sm:block">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 md:h-8 md:w-8 text-white drop-shadow-lg" viewBox="0 0 640 512" fill="currentColor">
                    <path d="M323.4 85.2l-96.8 78.4c-16.1 13-19.2 36.4-7 53.1c12.9 17.8 38 21.3 55.3 7.8l99.3-77.2c7-5.4 17-4.2 22.5 2.8s4.2 17-2.8 22.5l-20.9 16.2L550.2 352H592c26.5 0 48-21.5 48-48V176c0-26.5-21.5-48-48-48H516h-4-.7l-3.9-2.5L434.8 79c-15.3-9.8-33.2-15-51.4-15c-21.8 0-43 7.5-60 21.2zm22.8 124.4l-51.7 40.2C263 274.4 217.3 268 193.7 235.6c-22.2-30.5-16.6-73.1 12.7-96.8l83.2-67.3c-11.6-4.9-24.1-7.4-36.8-7.4C234 64 215.7 69.6 200 80l-72 48H48c-26.5 0-48 21.5-48 48V304c0 26.5 21.5 48 48 48H156.2l91.4 83.4c19.6 17.9 49.9 16.5 67.8-3.1c5.5-6.1 9.2-13.2 11.1-20.6l17 15.6c19.5 17.9 49.9 16.6 67.8-2.9c4.5-4.9 7.8-10.6 9.9-16.5c19.4 13 45.8 10.3 62.1-7.5c17.9-19.5 16.6-49.9-2.9-67.8l-134.2-123z"/>
                  </svg>
                </div>
                <h1 className="text-xs sm:text-sm md:text-lg lg:text-xl xl:text-2xl font-bold text-white leading-tight">
                  {t('header.title')}
                </h1>
              </div>
              <div className="hidden sm:flex items-center justify-center gap-2 md:gap-3 flex-wrap">
                <div className="flex items-center gap-1">
                  <svg className="w-3 h-3 md:w-4 md:h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  <p className="text-[10px] md:text-xs text-white/90">{t('header.projectManager')}</p>
                </div>
                <div className="flex items-center gap-1">
                  <svg className="w-3 h-3 md:w-4 md:h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  <p className="text-[10px] md:text-xs text-white/90">{t('header.projectCoordinator')}</p>
                </div>
              </div>
            </div>

            {/* User Info & Actions - Responsive */}
            <div className="flex items-center gap-1 sm:gap-2 lg:gap-3">
              {/* جرس التنبيهات للبلاغات بانتظار المراجعة */}
              {pendingReviewCount > 0 && (
                <div className="relative">
                  <button 
                    onClick={() => setNotificationsOpen(!notificationsOpen)}
                    className="relative p-2 hover:bg-white/10 rounded-lg transition-colors"
                    title={`${pendingReviewCount} بلاغات بانتظار المراجعة`}
                  >
                    <svg 
                      className="w-6 h-6 sm:w-7 sm:h-7 text-yellow-300 animate-pulse" 
                      fill="currentColor" 
                      viewBox="0 0 24 24"
                    >
                      <path d="M12 2C10.9 2 10 2.9 10 4V4.29C7.03 5.17 5 7.9 5 11V17L3 19V20H21V19L19 17V11C19 7.9 16.97 5.17 14 4.29V4C14 2.9 13.1 2 12 2ZM12 23C13.11 23 14 22.11 14 21H10C10 22.11 10.89 23 12 23Z"/>
                    </svg>
                    {/* Badge للعدد */}
                    <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                      {pendingReviewCount > 9 ? '9+' : pendingReviewCount}
                    </span>
                  </button>
                  
                  {/* Dropdown للإشعارات */}
                  {notificationsOpen && (
                    <>
                      {/* Overlay لإغلاق الـ dropdown عند الضغط خارجه */}
                      <div 
                        className="fixed inset-0 z-40" 
                        onClick={() => setNotificationsOpen(false)}
                      ></div>
                      
                      <div className="absolute left-0 mt-2 w-72 sm:w-80 bg-white rounded-lg shadow-xl z-50 overflow-hidden">
                        <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-4 py-3">
                          <h3 className="text-white font-bold text-sm">بلاغات جديدة بانتظار المراجعة</h3>
                          <p className="text-blue-100 text-xs mt-1">إجمالي: {pendingReviewCount} بلاغ</p>
                        </div>
                        
                        <div className="max-h-96 overflow-y-auto">
                          {governorateCounts.length === 0 ? (
                            <div className="px-4 py-6 text-center text-gray-500 text-sm">
                              لا توجد بلاغات جديدة
                            </div>
                          ) : (
                            <div className="divide-y divide-gray-100">
                              {governorateCounts.map((item, index) => (
                                <Link
                                  key={index}
                                  to={`/reports?review_status=بانتظار+المراجعة&governorate=${encodeURIComponent(item.governorate)}&t=${Date.now()}`}
                                  onClick={() => {
                                    setNotificationsOpen(false);
                                  }}
                                  className="block px-4 py-3 hover:bg-blue-50 transition-colors"
                                >
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                      <svg className="w-5 h-5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                                        <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                                      </svg>
                                      <span className="text-sm font-medium text-gray-900">{item.governorate}</span>
                                    </div>
                                    <span className="inline-flex items-center justify-center px-2.5 py-1 text-xs font-bold text-white bg-red-500 rounded-full">
                                      {item.count}
                                    </span>
                                  </div>
                                </Link>
                              ))}
                            </div>
                          )}
                        </div>
                        
                        <div className="border-t border-gray-200 bg-gray-50 px-4 py-3">
                          <Link
                            to={`/reports?review_status=بانتظار+المراجعة&t=${Date.now()}`}
                            onClick={() => setNotificationsOpen(false)}
                            className="text-sm text-blue-600 hover:text-blue-800 font-medium flex items-center justify-center gap-1"
                          >
                            <span>عرض جميع البلاغات</span>
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                            </svg>
                          </Link>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
              
              {/* Profile Picture */}
              {user.profile_picture ? (
                <img 
                  src={user.profile_picture} 
                  alt="Profile" 
                  className="w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 rounded-full object-cover border-2 border-white shadow-lg cursor-pointer hover:border-yellow-300 transition-all"
                  title={user.full_name || user.username}
                />
              ) : (
                <div className="w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 rounded-full bg-white/20 flex items-center justify-center text-white text-lg sm:text-xl md:text-2xl font-bold border-2 border-white shadow-lg">
                  {user.full_name?.charAt(0) || user.username?.charAt(0) || '👤'}
                </div>
              )}
              
              {/* User Name - Hidden on small screens */}
              <span className="hidden md:flex text-white font-medium items-center gap-2 text-sm lg:text-base">
                {user.title && (
                  <span className="text-lg lg:text-2xl" title={user.title}>
                    {user.title.includes('مهندس') || user.title.includes('المهندس') ? '👨‍💼' : 
                     user.title.includes('دكتور') || user.title.includes('الدكتور') ? '👨‍⚕️' :
                     user.title.includes('أستاذ') || user.title.includes('الأستاذ') ? '👨‍🏫' :
                     user.title.includes('مدير') || user.title.includes('المدير') ? '👔' :
                     '👤'}
                  </span>
                )}
                <span>{user.full_name}</span>
              </span>
              
              {/* Admin Badge */}
              {user.role === 'admin' && (
                <span className="hidden sm:inline-block bg-purple-100 text-purple-800 text-[10px] sm:text-xs font-semibold px-1.5 sm:px-2.5 py-0.5 rounded">
                  {t('header.admin')}
                </span>
              )}
              
              {/* Language Toggle Button */}
              <button
                onClick={toggleLanguage}
                className="bg-blue-500 hover:bg-blue-600 text-white px-2 py-1.5 sm:px-3 sm:py-2 lg:px-4 rounded-lg text-xs sm:text-sm font-medium transition-colors flex items-center gap-1"
                title={i18n.language === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M7 2a1 1 0 011 1v1h3a1 1 0 110 2H9.578a18.87 18.87 0 01-1.724 4.78c.29.354.596.696.914 1.026a1 1 0 11-1.44 1.389c-.188-.196-.373-.396-.554-.6a19.098 19.098 0 01-3.107 3.567 1 1 0 01-1.334-1.49 17.087 17.087 0 003.13-3.733 18.992 18.992 0 01-1.487-2.494 1 1 0 111.79-.89c.234.47.489.928.764 1.372.417-.934.752-1.913.997-2.927H3a1 1 0 110-2h3V3a1 1 0 011-1zm6 6a1 1 0 01.894.553l2.991 5.982a.869.869 0 01.02.037l.99 1.98a1 1 0 11-1.79.895L15.383 16h-4.764l-.723 1.447a1 1 0 11-1.788-.894l.99-1.98.019-.038 2.99-5.982A1 1 0 0113 8zm-1.382 6h2.764L13 11.236 11.618 14z" clipRule="evenodd" />
                </svg>
                <span className="hidden md:inline">{i18n.language === 'ar' ? 'EN' : 'عربي'}</span>
              </button>
              
              {/* Logout Button - Responsive */}
              <button
                onClick={onLogout}
                className="bg-red-500 hover:bg-red-600 text-white px-2 py-1.5 sm:px-3 sm:py-2 lg:px-4 rounded-lg text-xs sm:text-sm font-medium transition-colors"
              >
                <span className="hidden sm:inline">{t('common.logout')}</span>
                <span className="sm:hidden">خروج</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="flex relative">
        {/* Mobile Sidebar */}
        <div className={`lg:hidden fixed inset-0 z-50 ${sidebarOpen ? 'block' : 'hidden'}`}>
          {/* Overlay */}
          <div 
            className="absolute inset-0 bg-black bg-opacity-50"
            onClick={() => setSidebarOpen(false)}
          />
          {/* Sidebar Content */}
          <aside className="absolute top-0 right-0 w-64 h-full bg-white shadow-xl overflow-y-auto">
            <div className="flex justify-between items-center p-4 border-b bg-blue-600 sticky top-0">
              <h2 className="text-lg font-bold text-white">{t('sidebar.dashboard')}</h2>
              <button
                onClick={() => setSidebarOpen(false)}
                className="text-white hover:bg-blue-700 p-2 rounded-lg"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <nav className="p-3 space-y-2 pb-20">
              {/* لوحة التحكم */}
              <Link to="/" onClick={() => setSidebarOpen(false)} className={`block px-3 py-2.5 rounded-lg text-sm ${isActive('/') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}>
                <svg className="inline-block w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
                {t('sidebar.dashboard')}
              </Link>
              
              {/* قائمة المشاريع */}
              <div>
                <button
                  onClick={() => setProjectsOpen(!projectsOpen)}
                  className="w-full block px-3 py-2.5 rounded-lg text-gray-700 hover:bg-gray-100 text-right text-sm"
                >
                  <svg className="inline-block w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                  </svg>
                  {t('sidebar.projects')}
                  <svg className={`inline-block w-3 h-3 mr-2 transition-transform ${projectsOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                {projectsOpen && (
                  <div className="mr-3 mt-1 space-y-1">
                    {(user.projects.length === 0 || user.projects.includes('مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط')) && (
                      <Link to="/reports?project=مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط" onClick={() => setSidebarOpen(false)} className="block px-3 py-2 rounded-lg text-xs text-gray-600 hover:bg-gray-50">
                        📊 {t('sidebar.westernProject')}
                      </Link>
                    )}
                    {(user.projects.length === 0 || user.projects.includes('مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط')) && (
                      <Link to="/reports?project=مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط" onClick={() => setSidebarOpen(false)} className="block px-3 py-2 rounded-lg text-xs text-gray-600 hover:bg-gray-50">
                        📊 {t('sidebar.northernProject')}
                      </Link>
                    )}
                    {(user.projects.length === 0 || user.projects.includes('مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط')) && (
                      <Link to="/reports?project=مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط" onClick={() => setSidebarOpen(false)} className="block px-3 py-2 rounded-lg text-xs text-gray-600 hover:bg-gray-50">
                        📊 {t('sidebar.southernProject')}
                      </Link>
                    )}
                  </div>
                )}
              </div>
              
              {/* فريق العمل */}
              <Link to="/team" onClick={() => setSidebarOpen(false)} className={`block px-3 py-2.5 rounded-lg text-sm ${isActive('/team') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}>
                <svg className="inline-block w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                {t('sidebar.team')}
              </Link>
              
              {/* رسائل الدعم */}
              {(user?.role === 'admin' || user?.username === 'Eng Mahmoud Haroun' || user?.username === 'mahmoud_haroun') && (
                <Link to="/support-messages" onClick={() => setSidebarOpen(false)} className={`block px-3 py-2.5 rounded-lg text-sm ${isActive('/support-messages') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}>
                  <svg className="inline-block w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
                  رسائل الدعم
                </Link>
              )}
              
              {/* المقاولين */}
              <Link to="/contractors" onClick={() => setSidebarOpen(false)} className={`block px-3 py-2.5 rounded-lg text-sm ${isActive('/contractors') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}>
                <svg className="inline-block w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
                {t('sidebar.contractors')}
              </Link>
              
              {/* المستخلصات */}
              {canViewExtracts() && (
                <Link to="/extracts" onClick={() => setSidebarOpen(false)} className={`block px-3 py-2.5 rounded-lg text-sm ${isActive('/extracts') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}>
                  <svg className="inline-block w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                  {t('sidebar.extracts')}
                </Link>
              )}
              
              {/* إدارة المستخدمين */}
              {(user?.role === 'admin' || user?.can_create_subusers === true) && (
                <Link to="/users" onClick={() => setSidebarOpen(false)} className={`block px-3 py-2.5 rounded-lg text-sm ${isActive('/users') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}>
                  <svg className="inline-block w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
                  {t('sidebar.users')}
                </Link>
              )}
              
              {/* سلة المحذوفات */}
              <Link to="/trash" onClick={() => setSidebarOpen(false)} className={`block px-3 py-2.5 rounded-lg text-sm ${isActive('/trash') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}>
                <svg className="inline-block w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                {t('sidebar.trash')}
              </Link>
              
              {/* الإعدادات */}
              <Link to="/settings" onClick={() => setSidebarOpen(false)} className={`block px-3 py-2.5 rounded-lg text-sm ${isActive('/settings') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}>
                <svg className="inline-block w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                {t('sidebar.settings')}
              </Link>
            </nav>
          </aside>
        </div>
        
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:w-48 xl:w-56 bg-white shadow-md min-h-screen">
          <nav className="p-3 sm:p-4 space-y-2">
            <Link
              to="/"
              onClick={() => setSidebarOpen(false)}
              className={`block px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg transition-colors text-sm sm:text-base ${isActive('/') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              <svg className="inline-block w-4 h-4 sm:w-5 sm:h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              {t('sidebar.dashboard')}
            </Link>
            
            {/* Projects Menu */}
            <div>
              <button
                onClick={() => setProjectsOpen(!projectsOpen)}
                className="w-full block px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg transition-colors text-gray-700 hover:bg-gray-100 text-right text-sm sm:text-base"
              >
                <svg className="inline-block w-4 h-4 sm:w-5 sm:h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                </svg>
                {t('sidebar.projects')}
                <svg className={`inline-block w-3 h-3 sm:w-4 sm:h-4 mr-2 transition-transform ${projectsOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              
              {projectsOpen && (
                <div className="mr-3 sm:mr-4 mt-1 space-y-1">
                  {(user.projects.length === 0 || user.projects.includes('مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط')) && (
                    <Link
                      to="/reports?project=مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط"
                      onClick={() => setSidebarOpen(false)}
                      className={`block px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm transition-colors ${location.search.includes('القطاع الأوسط') && location.search.includes('الغربية') ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                    >
                      📊 {t('sidebar.westernProject')}
                    </Link>
                  )}
                  {(user.projects.length === 0 || user.projects.includes('مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط')) && (
                    <Link
                      to="/reports?project=مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط"
                      onClick={() => setSidebarOpen(false)}
                      className={`block px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm transition-colors ${location.search.includes('القطاع الأوسط') && location.search.includes('الشمالية') ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                    >
                      📊 {t('sidebar.northernProject')}
                    </Link>
                  )}
                  {(user.projects.length === 0 || user.projects.includes('مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط')) && (
                    <Link
                      to="/reports?project=مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط"
                      onClick={() => setSidebarOpen(false)}
                      className={`block px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm transition-colors ${location.search.includes('القطاع الأوسط') && location.search.includes('الجنوبية') ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                    >
                      📊 {t('sidebar.southernProject')}
                    </Link>
                  )}
                </div>
              )}
            </div>
            
            <Link
              to="/team"
              onClick={() => setSidebarOpen(false)}
              className={`block px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg transition-colors text-sm sm:text-base ${isActive('/team') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              <svg className="inline-block w-4 h-4 sm:w-5 sm:h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              {t('sidebar.team')}
            </Link>

            {/* رسائل الدعم */}
            {(user.role === 'admin' || user.username === 'Eng Mahmoud Haroun' || user.username === 'mahmoud_haroun') && (
              <Link
                to="/support-messages"
                onClick={() => setSidebarOpen(false)}
                className={`block px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg transition-colors text-sm sm:text-base ${isActive('/support-messages') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
              >
                <svg className="inline-block w-4 h-4 sm:w-5 sm:h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
                رسائل الدعم
              </Link>
            )}
            
            <Link
              to="/contractors"
              onClick={() => setSidebarOpen(false)}
              className={`block px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg transition-colors text-sm sm:text-base ${isActive('/contractors') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              <svg className="inline-block w-4 h-4 sm:w-5 sm:h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
              {t('sidebar.contractors')}
            </Link>
            
            {/* المستخلصات - تظهر فقط للمستوى الأول والثاني ومحمود هارون */}
            {canViewExtracts() && (
              <Link
                to="/extracts"
                onClick={() => setSidebarOpen(false)}
                className={`block px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg transition-colors text-sm sm:text-base ${isActive('/extracts') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
              >
                <svg className="inline-block w-4 h-4 sm:w-5 sm:h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                {t('sidebar.extracts')}
              </Link>
            )}
            
            {/* أيقونة المستخدمين - تظهر فقط للمستخدمين الذين يمكنهم إنشاء مستخدمين فرعيين */}
            {(user.role === 'admin' || user.can_create_subusers === true) && (
              <Link
                to="/users"
                onClick={() => setSidebarOpen(false)}
                className={`block px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg transition-colors text-sm sm:text-base ${isActive('/users') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
              >
                <svg className="inline-block w-4 h-4 sm:w-5 sm:h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
                {t('sidebar.users')}
              </Link>
            )}
            
            <Link
              to="/trash"
              onClick={() => setSidebarOpen(false)}
              className={`block px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg transition-colors text-sm sm:text-base ${isActive('/trash') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              <svg className="inline-block w-4 h-4 sm:w-5 sm:h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              {t('sidebar.trash')}
            </Link>
            
            <Link
              to="/settings"
              onClick={() => setSidebarOpen(false)}
              className={`block px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg transition-colors text-sm sm:text-base ${isActive('/settings') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              <svg className="inline-block w-4 h-4 sm:w-5 sm:h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              {t('sidebar.settings')}
            </Link>
          </nav>
        </aside>

        {/* Main Content - Responsive */}
        <main className="flex-1 p-3 sm:p-4 md:p-5 lg:p-6 w-full min-h-[calc(100vh-200px)] overflow-x-hidden">
          <div className="max-w-full">
            {children}
          </div>
        </main>
      </div>

      {/* Footer - يظهر في جميع الصفحات */}
      <footer className="bg-gradient-to-r from-blue-600 to-blue-800 text-white py-4 sm:py-6 mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row justify-between items-center gap-3 sm:gap-4">
            {/* معلومات المطور */}
            <div className="text-center sm:text-right">
              <p className="text-xs sm:text-sm font-medium mb-1">
                تم إنشاء هذه المنصة بواسطة
              </p>
              <p className="text-sm sm:text-base font-bold">
                م/ محمود محمد هارون
              </p>
              <p className="text-xs sm:text-sm text-blue-200">
                مهندس نظم المعلومات
              </p>
            </div>

            {/* الشعار أو معلومات إضافية */}
            <div className="text-center sm:text-left">
              <p className="text-xs sm:text-sm text-blue-100">
                © 2025 نظام إدارة البلاغات المستلمة من WFM
              </p>
              <p className="text-xs text-blue-200">
                جميع الحقوق محفوظة
              </p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default Layout;
