import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Layout from '../components/Layout';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function Trash({ user, onLogout }) {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDeletedReports();
  }, []);

  const fetchDeletedReports = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        console.error('No authentication token found');
        setLoading(false);
        return;
      }
      
      const response = await axios.get(`${API}/reports-trash`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      setReports(response.data);
    } catch (error) {
      console.error('Failed to fetch deleted reports:', error);
      if (error.response?.status === 401) {
        alert('انتهت صلاحية الجلسة. الرجاء تسجيل الدخول مرة أخرى');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = async (id) => {
    try {
      const token = localStorage.getItem('token');
      await axios.post(`${API}/reports-trash/${id}/restore`, {}, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      fetchDeletedReports();
    } catch (error) {
      console.error('Failed to restore report:', error);
      alert('حدث خطأ في استرداد البلاغ');
    }
  };

  const handlePermanentDelete = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا البلاغ نهائياً؟ لا يمكن استرجاعه!')) return;
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API}/reports-trash/${id}/permanent`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      fetchDeletedReports();
    } catch (error) {
      console.error('Failed to permanently delete report:', error);
      alert('حدث خطأ في حذف البلاغ نهائياً');
    }
  };

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-red-100 p-3 rounded-lg">
              <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </div>
            <div>
              <h2 className="text-3xl font-bold text-gray-900">سلة المحذوفات</h2>
              <p className="text-sm text-gray-500 mt-1">جميع البلاغات المحذوفة حسب صلاحياتك</p>
            </div>
          </div>
          <div className="bg-blue-50 px-4 py-2 rounded-lg">
            <span className="text-sm text-gray-600">إجمالي البلاغات المحذوفة: </span>
            <span className="text-lg font-bold text-blue-600">{reports.length}</span>
          </div>
        </div>
        
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gradient-to-r from-red-50 to-orange-50">
                <tr>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-700 uppercase tracking-wider">رقم البلاغ</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-700 uppercase tracking-wider">رقم الرخصة</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-700 uppercase tracking-wider">المحافظة</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-700 uppercase tracking-wider">المشروع</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-700 uppercase tracking-wider">تم الحذف بواسطة</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-700 uppercase tracking-wider">تاريخ ووقت الحذف</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-700 uppercase tracking-wider">إجراءات</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td colSpan="6" className="px-6 py-4 text-center text-gray-500">
                      جاري التحميل...
                    </td>
                  </tr>
                ) : reports.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="px-6 py-4 text-center text-gray-500">
                      سلة المحذوفات فارغة
                    </td>
                  </tr>
                ) : (
                  reports.map(report => (
                    <tr key={report.id}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        {report.report_number}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {report.license_number}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {report.governorate}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        <div className="flex items-center">
                          <svg className="w-4 h-4 ml-1 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                          </svg>
                          {report.deleted_by_name || report.deleted_by || 'غير معروف'}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        <div className="flex flex-col">
                          <span className="font-medium">
                            {report.deleted_at ? new Date(report.deleted_at).toLocaleDateString('en-GB') : '-'}
                          </span>
                          <span className="text-xs text-gray-500">
                            {report.deleted_at ? new Date(report.deleted_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2 space-x-reverse">
                        <button 
                          onClick={() => handleRestore(report.id)} 
                          className="text-green-600 hover:text-green-900 mr-2"
                        >
                          استرداد
                        </button>
                        <button 
                          onClick={() => handlePermanentDelete(report.id)} 
                          className="text-red-600 hover:text-red-900"
                        >
                          حذف نهائي
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Layout>
  );
}

export default Trash;