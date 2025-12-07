import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

function Layout({ children, user, onLogout }) {
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const isActive = (path) => location.pathname === path;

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
            {/* Right Side: Mobile Menu + Logos */}
            <div className="flex items-center gap-2 sm:gap-3">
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
              
              {/* Company Logos - Hidden on mobile */}
              <div className="hidden md:flex items-center gap-2">
                <div className="bg-white/10 backdrop-blur-sm rounded-lg p-1.5 border border-white/20">
                  <img src="/nwc-logo.png" alt="شركة المياة الوطنية" className="h-10 w-auto" />
                </div>
                <div className="bg-white/10 backdrop-blur-sm rounded-lg p-1.5 border border-white/20">
                  <img src="/bayt-alkhibra-logo.png" alt="بيت الخبرة" className="h-10 w-auto" />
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
                  نظام إدارة البلاغات المستلمة من WFM
                </h1>
              </div>
              <div className="hidden sm:flex items-center justify-center gap-2 md:gap-3 flex-wrap">
                <div className="flex items-center gap-1">
                  <svg className="w-3 h-3 md:w-4 md:h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  <p className="text-[10px] md:text-xs text-white/90">م/ أحمد عبيدات - مدير المشاريع</p>
                </div>
                <div className="flex items-center gap-1">
                  <svg className="w-3 h-3 md:w-4 md:h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  <p className="text-[10px] md:text-xs text-white/90">أ/ أحمد حافظ - منسق المشاريع</p>
                </div>
              </div>
            </div>

            {/* User Info & Actions - Responsive */}
            <div className="flex items-center gap-1 sm:gap-2 lg:gap-3">
              {/* Profile Picture */}
              {user.profile_picture ? (
                <img 
                  src={user.profile_picture} 
                  alt="Profile" 
                  className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover border-2 border-white shadow-lg"
                />
              ) : (
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white/20 flex items-center justify-center text-white text-sm sm:text-lg font-bold border-2 border-white shadow-lg">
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
                  مسؤول
                </span>
              )}
              
              {/* Logout Button - Responsive */}
              <button
                onClick={onLogout}
                className="bg-red-500 hover:bg-red-600 text-white px-2 py-1.5 sm:px-3 sm:py-2 lg:px-4 rounded-lg text-xs sm:text-sm font-medium transition-colors"
              >
                <span className="hidden sm:inline">تسجيل الخروج</span>
                <span className="sm:hidden">خروج</span>
              </button>
            </div>
          </div>
        </div>

        {/* Logos - Responsive, hidden on mobile */}
        <div className="hidden md:block absolute top-2 lg:top-4 left-0 right-0 pointer-events-none">
          <div className="max-w-7xl mx-auto px-4 flex justify-between items-center">
            <div className="opacity-30 hover:opacity-100 transition-opacity">
              <img 
                src="/bayt-alkhibra-logo.png" 
                alt="بيت الخبرة" 
                className="h-12 lg:h-16 xl:h-20 w-auto object-contain"
              />
            </div>
            <div className="opacity-30 hover:opacity-100 transition-opacity">
              <img 
                src="/nwc-logo.png" 
                alt="شركة المياة الوطنية" 
                className="h-12 lg:h-16 xl:h-20 w-auto object-contain"
              />
            </div>
          </div>
        </div>
      </header>

      <div className="flex relative">
        {/* Overlay for mobile sidebar */}
        {sidebarOpen && (
          <div 
            className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          ></div>
        )}

        {/* Sidebar - Responsive & Compact */}
        <aside className={`
          fixed lg:static inset-y-0 right-0 z-50
          w-56 lg:w-48 xl:w-56 bg-white shadow-md min-h-screen
          transform transition-transform duration-300 ease-in-out
          ${sidebarOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'}
        `}>
          {/* Close button for mobile */}
          <div className="lg:hidden flex justify-between items-center p-4 border-b">
            <h2 className="text-lg font-bold text-gray-800">القائمة</h2>
            <button
              onClick={() => setSidebarOpen(false)}
              className="text-gray-600 hover:text-gray-800 p-1"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <nav className="p-3 sm:p-4 space-y-2">
            <Link
              to="/"
              onClick={() => setSidebarOpen(false)}
              className={`block px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg transition-colors text-sm sm:text-base ${isActive('/') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              <svg className="inline-block w-4 h-4 sm:w-5 sm:h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              لوحة التحكم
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
                المشاريع
                <svg className={`inline-block w-3 h-3 sm:w-4 sm:h-4 mr-2 transition-transform ${projectsOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              
              {projectsOpen && (
                <div className="mr-3 sm:mr-4 mt-1 space-y-1">
                  {(user.projects.length === 0 || user.projects.includes('مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط')) && (
                    <>
                      <Link
                        to="/project/west"
                        onClick={() => setSidebarOpen(false)}
                        className={`block px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm transition-colors ${location.pathname === '/project/west' ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                      >
                        📊 المحافظات الغربية
                      </Link>
                      <Link
                        to="/reports?project=مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط"
                        onClick={() => setSidebarOpen(false)}
                        className={`block px-3 sm:px-4 py-2 mr-3 sm:mr-4 rounded-lg text-[10px] sm:text-xs transition-colors ${location.search.includes('القطاع الأوسط') && location.search.includes('الغربية') ? 'bg-green-100 text-green-700' : 'text-gray-500 hover:bg-gray-50'}`}
                      >
                        📋 البلاغات
                      </Link>
                    </>
                  )}
                  {(user.projects.length === 0 || user.projects.includes('مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط')) && (
                    <>
                      <Link
                        to="/project/north"
                        onClick={() => setSidebarOpen(false)}
                        className={`block px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm transition-colors ${location.pathname === '/project/north' ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                      >
                        📊 المحافظات الشمالية
                      </Link>
                      <Link
                        to="/reports?project=مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط"
                        onClick={() => setSidebarOpen(false)}
                        className={`block px-3 sm:px-4 py-2 mr-3 sm:mr-4 rounded-lg text-[10px] sm:text-xs transition-colors ${location.search.includes('القطاع الأوسط') && location.search.includes('الشمالية') ? 'bg-green-100 text-green-700' : 'text-gray-500 hover:bg-gray-50'}`}
                      >
                        📋 البلاغات
                      </Link>
                    </>
                  )}
                  {(user.projects.length === 0 || user.projects.includes('مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط')) && (
                    <>
                      <Link
                        to="/project/south"
                        onClick={() => setSidebarOpen(false)}
                        className={`block px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm transition-colors ${location.pathname === '/project/south' ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                      >
                        📊 المحافظات الجنوبية
                      </Link>
                      <Link
                        to="/reports?project=مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط"
                        onClick={() => setSidebarOpen(false)}
                        className={`block px-3 sm:px-4 py-2 mr-3 sm:mr-4 rounded-lg text-[10px] sm:text-xs transition-colors ${location.search.includes('القطاع الأوسط') && location.search.includes('الجنوبية') ? 'bg-green-100 text-green-700' : 'text-gray-500 hover:bg-gray-50'}`}
                      >
                        📋 البلاغات
                      </Link>
                    </>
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
              فريق العمل
            </Link>
            
            <Link
              to="/contractors"
              onClick={() => setSidebarOpen(false)}
              className={`block px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg transition-colors text-sm sm:text-base ${isActive('/contractors') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              <svg className="inline-block w-4 h-4 sm:w-5 sm:h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
              المقاولون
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
                المستخلصات
              </Link>
            )}
            
            <Link
              to="/users"
              onClick={() => setSidebarOpen(false)}
              className={`block px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg transition-colors text-sm sm:text-base ${isActive('/users') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              <svg className="inline-block w-4 h-4 sm:w-5 sm:h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
              إدارة المستخدمين
            </Link>
            
            <Link
              to="/trash"
              onClick={() => setSidebarOpen(false)}
              className={`block px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg transition-colors text-sm sm:text-base ${isActive('/trash') ? 'bg-blue-500 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              <svg className="inline-block w-4 h-4 sm:w-5 sm:h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              سلة المحذوفات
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
              الإعدادات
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
