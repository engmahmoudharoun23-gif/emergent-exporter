import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const PROJECTS = [
  'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط',
  'مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط',
  'مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط'
];

const MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

function Extracts({ user, onLogout }) {
  const [extracts, setExtracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showImagesModal, setShowImagesModal] = useState(false);
  const [selectedImages, setSelectedImages] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    fetchExtracts();
  }, [selectedProject]);

  // فلترة المستخلصات حسب الحالة
  const filteredExtracts = extracts.filter(extract => {
    if (statusFilter === 'all') return true;
    return extract.status === statusFilter;
  });

  const fetchExtracts = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedProject) {
        params.append('project', selectedProject);
      }
      const response = await axios.get(`${API}/extracts?${params}`);
      setExtracts(response.data);
    } catch (error) {
      console.error('Failed to fetch extracts:', error);
      alert('فشل في تحميل المستخلصات');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (extractId) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا المستخلص؟')) {
      return;
    }

    try {
      await axios.delete(`${API}/extracts/${extractId}`);
      alert('تم حذف المستخلص بنجاح');
      fetchExtracts();
    } catch (error) {
      console.error('Failed to delete extract:', error);
      alert('فشل في حذف المستخلص');
    }
  };

  const handleApprove = async (extractId) => {
    if (!window.confirm('هل أنت متأكد من اعتماد هذا المستخلص؟')) {
      return;
    }

    try {
      const formData = new FormData();
      formData.append('status', 'approved');

      await axios.put(`${API}/extracts/${extractId}`, formData);
      alert('✅ تم اعتماد المستخلص بنجاح');
      fetchExtracts();
    } catch (error) {
      console.error('Failed to approve extract:', error);
      alert('فشل في اعتماد المستخلص');
    }
  };

  const handleReject = async (extractId) => {
    if (!window.confirm('هل أنت متأكد من رفض هذا المستخلص؟')) {
      return;
    }

    try {
      const formData = new FormData();
      formData.append('status', 'rejected');

      await axios.put(`${API}/extracts/${extractId}`, formData);
      alert('❌ تم رفض المستخلص');
      fetchExtracts();
    } catch (error) {
      console.error('Failed to reject extract:', error);
      alert('فشل في رفض المستخلص');
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      pending: 'bg-yellow-100 text-yellow-800',
      approved: 'bg-green-100 text-green-800',
      rejected: 'bg-red-100 text-red-800'
    };

    const labels = {
      pending: 'تم رفع المستخلص لاعتماده',
      approved: 'معتمد',
      rejected: 'مرفوض'
    };

    return (
      <span className={`px-3 py-1 rounded-full text-xs sm:text-sm font-semibold ${styles[status] || styles.pending}`}>
        {labels[status] || status}
      </span>
    );
  };

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">المستخلصات الشهرية</h1>
          <Link
            to="/extracts/new"
            className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white px-4 sm:px-6 py-2 sm:py-3 rounded-lg font-medium transition-colors text-center"
          >
            + إضافة مستخلص جديد
          </Link>
        </div>

        {/* الفلاتر */}
        <div className="bg-white rounded-lg shadow-md p-4 sm:p-6 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* فلتر المشروع */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                تصفية حسب المشروع
              </label>
              <select
                value={selectedProject}
                onChange={(e) => setSelectedProject(e.target.value)}
                className="w-full px-3 sm:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm sm:text-base"
              >
                <option value="">جميع المشاريع</option>
                {PROJECTS.map((project) => (
                  <option key={project} value={project}>
                    {project}
                  </option>
                ))}
              </select>
            </div>

            {/* فلتر الحالة - للـ Admin فقط */}
            {user.role === 'admin' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  تصفية حسب الحالة
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full px-3 sm:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm sm:text-base"
                >
                  <option value="all">جميع الحالات</option>
                  <option value="pending">⏳ معلقة (تحتاج اعتماد)</option>
                  <option value="approved">✅ معتمدة</option>
                  <option value="rejected">❌ مرفوضة</option>
                </select>
              </div>
            )}
          </div>

          {/* عداد المستخلصات المعلقة للـ Admin */}
          {user.role === 'admin' && (
            <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
              <p className="text-sm font-medium text-yellow-800">
                📋 المستخلصات المعلقة التي تحتاج اعتمادك: 
                <span className="text-lg font-bold mr-2">
                  {extracts.filter(e => e.status === 'pending').length}
                </span>
              </p>
            </div>
          )}
        </div>

        {/* قائمة المستخلصات */}
        {loading ? (
          <div className="flex justify-center items-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        ) : filteredExtracts.length === 0 ? (
          <div className="bg-white rounded-lg shadow-md p-8 text-center">
            <p className="text-gray-500 text-lg">لا توجد مستخلصات</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {filteredExtracts.map((extract) => (
              <div 
                key={extract.id} 
                className={`bg-white rounded-lg shadow-md overflow-hidden hover:shadow-lg transition-shadow ${
                  extract.status === 'pending' ? 'ring-2 ring-yellow-400' : ''
                }`}
              >
                {/* شريط ملون حسب الحالة */}
                <div className={`h-2 ${
                  extract.status === 'pending' ? 'bg-yellow-400' : 
                  extract.status === 'approved' ? 'bg-green-500' : 
                  'bg-red-500'
                }`}></div>
                <div className="p-4 sm:p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex-1">
                      <h3 className="text-lg sm:text-xl font-bold text-gray-900 mb-2">
                        مستخلص شهر {MONTHS[extract.month - 1]} {extract.year}
                      </h3>
                      <p className="text-xs sm:text-sm text-gray-600 mb-2">
                        {extract.project}
                      </p>
                    </div>
                  </div>

                  <div className="mb-4">
                    {getStatusBadge(extract.status)}
                  </div>

                  <div className="flex items-center gap-2 mb-4 text-xs sm:text-sm text-gray-500">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <span>{extract.images.length} صورة</span>
                  </div>

                  <div className="text-xs text-gray-400 mb-4">
                    تم الإنشاء بواسطة: {extract.created_by_name || 'غير معروف'}
                  </div>

                  <div className="flex flex-col gap-2">
                    {/* أزرار الاعتماد/الرفض للـ Admin فقط */}
                    {user.role === 'admin' && extract.status === 'pending' && (
                      <div className="flex gap-2 pb-2 border-b border-gray-200">
                        <button
                          onClick={() => handleApprove(extract.id)}
                          className="flex-1 bg-green-600 hover:bg-green-700 text-white px-3 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-1"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          اعتماد
                        </button>
                        <button
                          onClick={() => handleReject(extract.id)}
                          className="flex-1 bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-1"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                          رفض
                        </button>
                      </div>
                    )}

                    {/* الأزرار العادية */}
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => {
                          setSelectedImages(extract.images);
                          setShowImagesModal(true);
                        }}
                        className="flex-1 bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors"
                      >
                        عرض الصور
                      </button>
                      <Link
                        to={`/extracts/edit/${extract.id}`}
                        className="flex-1 bg-gray-600 hover:bg-gray-700 text-white px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors text-center"
                      >
                        تعديل
                      </Link>
                      {user.role === 'admin' && (
                        <button
                          onClick={() => handleDelete(extract.id)}
                          className="bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors"
                        >
                          حذف
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Modal عرض الصور */}
        {showImagesModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
              <div className="p-4 sm:p-6">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg sm:text-xl font-bold text-gray-900">صور المستخلص ({selectedImages.length})</h3>
                  <button
                    onClick={() => setShowImagesModal(false)}
                    className="text-gray-500 hover:text-gray-700 text-2xl font-bold"
                  >
                    ×
                  </button>
                </div>
                
                {/* زر تحميل جميع الصور */}
                <div className="mb-4">
                  <button
                    onClick={() => {
                      selectedImages.forEach((image, index) => {
                        const link = document.createElement('a');
                        link.href = image;
                        link.download = `extract_image_${index + 1}.jpg`;
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                      });
                    }}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-3 rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    تحميل جميع الصور ({selectedImages.length})
                  </button>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {selectedImages.map((image, index) => (
                    <div key={index} className="relative border rounded-lg overflow-hidden group">
                      <img
                        src={image}
                        alt={`صورة ${index + 1}`}
                        className="w-full h-auto object-contain"
                      />
                      {/* أيقونة التحميل لكل صورة */}
                      <button
                        onClick={() => {
                          const link = document.createElement('a');
                          link.href = image;
                          link.download = `extract_image_${index + 1}.jpg`;
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                        }}
                        className="absolute bottom-2 right-2 bg-blue-600 hover:bg-blue-700 text-white p-2 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity shadow-lg"
                        title="تحميل الصورة"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                        </svg>
                      </button>
                      {/* رقم الصورة */}
                      <div className="absolute top-2 left-2 bg-black bg-opacity-60 text-white px-2 py-1 rounded text-sm font-medium">
                        {index + 1}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-6 flex justify-center">
                  <button
                    onClick={() => setShowImagesModal(false)}
                    className="bg-gray-600 hover:bg-gray-700 text-white px-6 py-2 rounded-lg font-medium transition-colors"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}

export default Extracts;
