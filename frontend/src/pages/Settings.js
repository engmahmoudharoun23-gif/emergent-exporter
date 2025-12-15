import React, { useState } from 'react';
import axios from 'axios';
import Layout from '../components/Layout';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function Settings({ user, onLogout }) {
  const [formData, setFormData] = useState({
    full_name: user.full_name,
    current_password: '',
    new_password: '',
    confirm_password: ''
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [profilePicture, setProfilePicture] = useState(user.profile_picture || null);
  const [uploadingPicture, setUploadingPicture] = useState(false);

  const handleProfilePictureChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // التحقق من نوع الملف فقط
    if (!file.type.startsWith('image/')) {
      setMessage({ type: 'error', text: 'الرجاء اختيار صورة' });
      return;
    }

    setUploadingPicture(true);
    setMessage({ type: '', text: '' });

    try {
      // تحويل الصورة إلى base64
      const reader = new FileReader();
      reader.onloadend = async () => {
        try {
          const base64String = reader.result;
          
          // رفع الصورة إلى الخادم
          const response = await axios.post(`${API}/auth/upload-profile-picture`, {
            picture: base64String
          });
          
          setProfilePicture(response.data.profile_picture);
          setMessage({ type: 'success', text: 'تم رفع الصورة الشخصية بنجاح!' });
          
          // إعادة تحميل الصفحة لتحديث الصورة
          setTimeout(() => {
            window.location.reload();
          }, 1500);
        } catch (uploadError) {
          console.error('Failed to upload profile picture:', uploadError);
          setMessage({ 
            type: 'error', 
            text: uploadError.response?.data?.detail || 'حدث خطأ في رفع الصورة' 
          });
          setUploadingPicture(false);
        }
      };
      
      reader.onerror = () => {
        setMessage({ type: 'error', text: 'حدث خطأ في قراءة الصورة' });
        setUploadingPicture(false);
      };
      
      reader.readAsDataURL(file);
    } catch (error) {
      console.error('Failed to read file:', error);
      setMessage({ 
        type: 'error', 
        text: 'حدث خطأ في قراءة الصورة' 
      });
      setUploadingPicture(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    setLoading(true);

    // التحقق من تطابق كلمة المرور الجديدة
    if (formData.new_password && formData.new_password !== formData.confirm_password) {
      setMessage({ type: 'error', text: 'كلمة المرور الجديدة غير متطابقة' });
      setLoading(false);
      return;
    }

    try {
      const updateData = {};
      
      // إضافة الاسم إذا تم تغييره
      if (formData.full_name !== user.full_name) {
        updateData.full_name = formData.full_name;
      }
      
      // إضافة كلمة المرور إذا تم إدخالها
      if (formData.current_password && formData.new_password) {
        updateData.current_password = formData.current_password;
        updateData.new_password = formData.new_password;
      }

      if (Object.keys(updateData).length === 0) {
        setMessage({ type: 'error', text: 'لم يتم إجراء أي تغييرات' });
        setLoading(false);
        return;
      }

      await axios.put(`${API}/auth/update-profile`, updateData);
      
      setMessage({ type: 'success', text: 'تم تحديث الملف الشخصي بنجاح!' });
      
      // مسح حقول كلمة المرور
      setFormData({
        ...formData,
        current_password: '',
        new_password: '',
        confirm_password: ''
      });

      // إعادة تحميل الصفحة بعد 2 ثانية لتحديث بيانات المستخدم
      setTimeout(() => {
        window.location.reload();
      }, 2000);

    } catch (error) {
      console.error('Failed to update profile:', error);
      setMessage({ 
        type: 'error', 
        text: error.response?.data?.detail || 'حدث خطأ في تحديث الملف الشخصي' 
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="max-w-2xl mx-auto space-y-6">
        <h2 className="text-3xl font-bold text-gray-900">الإعدادات</h2>

        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-xl font-bold text-gray-900 mb-4">معلومات الحساب</h3>
          
          {message.text && (
            <div className={`mb-4 p-4 rounded-lg ${message.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
              {message.text}
            </div>
          )}

          {/* قسم الصورة الشخصية */}
          <div className="mb-6 border-b pb-6">
            <h4 className="text-lg font-bold text-gray-900 mb-4">📸 الصورة الشخصية</h4>
            <div className="flex items-center gap-6">
              <div className="relative">
                {profilePicture ? (
                  <img 
                    src={profilePicture} 
                    alt="Profile" 
                    className="w-32 h-32 sm:w-36 sm:h-36 md:w-40 md:h-40 rounded-full object-cover border-4 border-blue-500 shadow-lg hover:border-blue-600 transition-all"
                  />
                ) : (
                  <div className="w-32 h-32 sm:w-36 sm:h-36 md:w-40 md:h-40 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white text-5xl sm:text-6xl font-bold shadow-lg">
                    {user.full_name?.charAt(0) || user.username?.charAt(0) || '👤'}
                  </div>
                )}
                {uploadingPicture && (
                  <div className="absolute inset-0 bg-black bg-opacity-50 rounded-full flex items-center justify-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-4 border-white border-t-transparent"></div>
                  </div>
                )}
              </div>
              <div className="flex-1">
                <label 
                  htmlFor="profile-picture-input" 
                  className="inline-block bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-medium cursor-pointer transition-colors"
                >
                  {uploadingPicture ? '⏳ جاري الرفع...' : '📤 رفع صورة جديدة'}
                </label>
                <input 
                  id="profile-picture-input"
                  type="file" 
                  accept="image/*"
                  onChange={handleProfilePictureChange}
                  disabled={uploadingPicture}
                  className="hidden"
                />
                <p className="text-xs text-gray-500 mt-2">
                  💡 يمكنك رفع صورة بأي حجم بتنسيق JPG أو PNG
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* معلومات المستخدم الثابتة */}
            <div className="bg-gray-50 p-4 rounded-lg space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">اسم المستخدم:</span>
                <span className="text-sm font-medium text-gray-900">{user.username}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">البريد الإلكتروني:</span>
                <span className="text-sm font-medium text-gray-900">{user.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">الدور:</span>
                <span className={`text-sm font-medium px-2 py-1 rounded ${user.role === 'admin' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'}`}>
                  {user.role === 'admin' ? 'مسؤول' : 'مستخدم'}
                </span>
              </div>
              {user.governorates && user.governorates.length > 0 && (
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">المحافظات:</span>
                  <span className="text-sm font-medium text-gray-900">{user.governorates.join(', ')}</span>
                </div>
              )}
            </div>

            {/* تعديل الاسم الكامل */}
            <div className="border-t pt-4">
              <h4 className="text-lg font-bold text-gray-900 mb-4">✏️ تعديل الاسم</h4>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                الاسم الكامل
              </label>
              <input
                type="text"
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-lg"
                placeholder="أدخل الاسم الكامل الجديد"
              />
              <p className="text-xs text-gray-500 mt-2">💡 قم بتغيير الاسم واضغط "حفظ التغييرات"</p>
            </div>

            {/* تغيير كلمة المرور */}
            <div className="border-t pt-6">
              <h4 className="text-lg font-bold text-gray-900 mb-4">🔒 تغيير كلمة المرور</h4>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    كلمة المرور الحالية
                  </label>
                  <input
                    type="password"
                    value={formData.current_password}
                    onChange={(e) => setFormData({ ...formData, current_password: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-lg"
                    placeholder="••••••••"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    كلمة المرور الجديدة
                  </label>
                  <input
                    type="password"
                    value={formData.new_password}
                    onChange={(e) => setFormData({ ...formData, new_password: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-lg"
                    placeholder="••••••••"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    تأكيد كلمة المرور الجديدة
                  </label>
                  <input
                    type="password"
                    value={formData.confirm_password}
                    onChange={(e) => setFormData({ ...formData, confirm_password: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-lg"
                    placeholder="••••••••"
                  />
                </div>
                <p className="text-xs text-gray-500">💡 اترك هذه الحقول فارغة إذا كنت لا تريد تغيير كلمة المرور</p>
              </div>
            </div>

            <div className="flex gap-4 pt-4 border-t">
              <button
                type="submit"
                disabled={loading}
                className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white px-8 py-4 rounded-lg font-bold text-lg transition-all shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? '⏳ جاري الحفظ...' : '💾 حفظ التغييرات'}
              </button>
            </div>
          </form>
        </div>

        {/* نصائح الأمان */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h4 className="text-sm font-bold text-blue-900 mb-2">💡 نصائح الأمان:</h4>
          <ul className="text-sm text-blue-800 space-y-1 list-disc list-inside">
            <li>استخدم كلمة مرور قوية تحتوي على أحرف وأرقام</li>
            <li>لا تشارك كلمة المرور مع أي شخص</li>
            <li>قم بتغيير كلمة المرور بشكل دوري</li>
            <li>سيتم تسجيل خروجك تلقائياً بعد تغيير كلمة المرور (سجل دخول مرة أخرى)</li>
          </ul>
        </div>

        {/* معلومات المطور */}
        <div className="bg-gradient-to-br from-blue-600 to-blue-800 rounded-xl shadow-2xl p-6 sm:p-8 text-white">
          <div className="flex flex-col items-center text-center space-y-4">
            {/* أيقونة */}
            <div className="w-16 h-16 sm:w-20 sm:h-20 bg-white bg-opacity-20 rounded-full flex items-center justify-center backdrop-blur-sm">
              <svg className="w-10 h-10 sm:w-12 sm:h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
              </svg>
            </div>

            {/* العنوان */}
            <div className="space-y-2">
              <h3 className="text-xl sm:text-2xl font-bold">
                تم إنشاء هذه المنصة بواسطة
              </h3>
              <div className="h-1 w-32 bg-white bg-opacity-50 rounded-full mx-auto"></div>
            </div>

            {/* معلومات المطور */}
            <div className="space-y-3 py-4">
              <h4 className="text-2xl sm:text-3xl font-black tracking-wide">
                م/ محمود محمد هارون
              </h4>
              <p className="text-lg sm:text-xl font-semibold text-blue-100">
                مهندس نظم المعلومات
              </p>
            </div>

            {/* معلومات إضافية */}
            <div className="w-full max-w-md pt-6 border-t border-white border-opacity-30">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="bg-white bg-opacity-10 rounded-lg p-3 backdrop-blur-sm">
                  <p className="text-blue-100 text-xs mb-1">التخصص</p>
                  <p className="font-semibold">نظم المعلومات</p>
                </div>
                <div className="bg-white bg-opacity-10 rounded-lg p-3 backdrop-blur-sm">
                  <p className="text-blue-100 text-xs mb-1">سنة الإنشاء</p>
                  <p className="font-semibold">2025</p>
                </div>
              </div>
            </div>

            {/* شكر */}
            <div className="pt-4">
              <p className="text-sm text-blue-100">
                🌟 شكراً لاستخدامك نظام إدارة البلاغات 🌟
              </p>
            </div>
          </div>
        </div>

        {/* معلومات النظام */}
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
          <h4 className="text-sm font-bold text-gray-900 mb-3">ℹ️ معلومات النظام:</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">الإصدار:</span>
              <span className="font-semibold text-gray-900">1.0.0</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">نوع النظام:</span>
              <span className="font-semibold text-gray-900">Full Stack</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">التقنيات:</span>
              <span className="font-semibold text-gray-900">React + FastAPI</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">قاعدة البيانات:</span>
              <span className="font-semibold text-gray-900">MongoDB</span>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}

export default Settings;
