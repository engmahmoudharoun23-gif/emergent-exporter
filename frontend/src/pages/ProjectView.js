import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Layout from '../components/Layout';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const PROJECT_NAMES = {
  west: 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط',
  north: 'مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط',
  south: 'مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط'
};

function ProjectView({ user, onLogout }) {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('trash');
  const [reports, setReports] = useState([]);
  const [deletedReports, setDeletedReports] = useState([]);
  const [stats, setStats] = useState({ total: 0, closed: 0, pending: 0 });
  const [loading, setLoading] = useState(false);
  
  const projectName = PROJECT_NAMES[projectId] || '';

  // التحقق من صلاحيات المستخدم للمشروع
  useEffect(() => {
    // إذا لم يكن Admin وليس لديه صلاحيات للمشروع، ارجع للرئيسية
    if (user.role !== 'admin' && user.projects && user.projects.length > 0) {
      if (!user.projects.includes(projectName)) {
        navigate('/');
        return;
      }
    }
    
    // عرض سلة المحذوفات مباشرة
    fetchDeletedReports();
  }, [activeTab, projectId, user, projectName, navigate]);

  const fetchReports = async () => {
    setLoading(true);
    try {
      // جلب أول 50 بلاغ فقط لتسريع التحميل
      const response = await axios.get(`${API}/reports?project=${encodeURIComponent(projectName)}&limit=50`);
      setReports(response.data);
    } catch (error) {
      console.error('Error fetching reports:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchDeletedReports = async () => {
    setLoading(true);
    try {
      const response = await axios.get(`${API}/reports-trash`);
      const filtered = response.data.filter(r => r.project === projectName);
      setDeletedReports(filtered);
    } catch (error) {
      console.error('Error fetching deleted reports:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    setLoading(true);
    try {
      const response = await axios.get(`${API}/reports?project=${encodeURIComponent(projectName)}`);
      const allReports = response.data;
      const closed = allReports.filter(r => r.status === 'تم الإصلاح' || r.status === 'تم الإصلاح-ومتبقي الأسفلت').length;
      setStats({
        total: allReports.length,
        closed: closed,
        pending: allReports.length - closed
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const deleteReport = async (id) => {
    if (window.confirm('هل أنت متأكد من حذف هذا البلاغ؟')) {
      try {
        await axios.delete(`${API}/reports/${id}`);
        fetchReports();
      } catch (error) {
        console.error('Error deleting report:', error);
        alert('حدث خطأ في حذف البلاغ');
      }
    }
  };

  const restoreReport = async (id) => {
    if (!window.confirm('هل أنت متأكد من استعادة هذا البلاغ؟')) return;
    
    try {
      await axios.patch(`${API}/reports/${id}/restore`);
      alert('تم استعادة البلاغ بنجاح');
      fetchDeletedReports();
    } catch (error) {
      console.error('Error restoring report:', error);
      alert('حدث خطأ في استعادة البلاغ');
    }
  };

  const permanentlyDeleteReport = async (id) => {
    if (!window.confirm('⚠️ تحذير: سيتم حذف البلاغ نهائياً ولن يمكن استعادته. هل أنت متأكد؟')) return;
    
    try {
      await axios.delete(`${API}/reports/${id}/permanent`);
      alert('تم حذف البلاغ نهائياً');
      fetchDeletedReports();
    } catch (error) {
      console.error('Error permanently deleting report:', error);
      alert('حدث خطأ في حذف البلاغ نهائياً');
    }
  };

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="max-w-7xl mx-auto">
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">{projectName}</h1>
          <p className="text-gray-600">إدارة وعرض جميع البلاغات الخاصة بهذا المشروع</p>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-lg shadow mb-6">
          <div className="border-b border-gray-200">
            {/* تم إزالة tabs - الصفحة تعرض فقط سلة المحذوفات */}
          </div>

          <div className="p-6">
            {loading && <div className="text-center py-8">جاري التحميل...</div>}

            {/* Trash Tab - Only section displayed */}
            {!loading && (
              <div>
                <h2 className="text-xl font-bold text-gray-900 mb-4">سلة المحذوفات ({deletedReports.length})</h2>
                
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">رقم البلاغ</th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">المحافظة</th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">تاريخ الحذف</th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">وقت الحذف</th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">الإجراءات</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {deletedReports.map(report => (
                        <tr key={report.id}>
                          <td className="px-6 py-4 whitespace-nowrap font-medium text-gray-900">{report.report_number}</td>
                          <td className="px-6 py-4 whitespace-nowrap text-gray-700">{report.governorate}</td>
                          <td className="px-6 py-4 whitespace-nowrap text-gray-700">
                            {report.deleted_at ? new Date(report.deleted_at).toLocaleDateString('en-GB') : '-'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-gray-700">
                            {report.deleted_at ? new Date(report.deleted_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '-'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              {/* أيقونة الاستعادة */}
                              <button
                                onClick={() => restoreReport(report.id)}
                                className="flex items-center gap-1 text-green-600 hover:text-green-900 hover:bg-green-50 px-3 py-1.5 rounded transition-colors"
                                title="استعادة البلاغ"
                              >
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                </svg>
                                <span className="text-sm font-medium">استعادة</span>
                              </button>
                              
                              {/* أيقونة الحذف النهائي */}
                              <button
                                onClick={() => permanentlyDeleteReport(report.id)}
                                className="flex items-center gap-1 text-red-600 hover:text-red-900 hover:bg-red-50 px-3 py-1.5 rounded transition-colors"
                                title="حذف نهائي"
                              >
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                                <span className="text-sm font-medium">حذف نهائي</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}

export default ProjectView;
