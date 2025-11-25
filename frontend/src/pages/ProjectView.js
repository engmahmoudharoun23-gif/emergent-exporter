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
  const [activeTab, setActiveTab] = useState('dashboard');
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
    
    if (activeTab === 'reports') {
      fetchReports();
    } else if (activeTab === 'trash') {
      fetchDeletedReports();
    } else if (activeTab === 'dashboard') {
      fetchStats();
    }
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
    try {
      await axios.post(`${API}/reports/${id}/restore`);
      fetchDeletedReports();
    } catch (error) {
      console.error('Error restoring report:', error);
      alert('حدث خطأ في استعادة البلاغ');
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
            <nav className="flex -mb-px">
              <button
                onClick={() => setActiveTab('dashboard')}
                className={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === 'dashboard'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                لوحة التحكم
              </button>
              <button
                onClick={() => setActiveTab('reports')}
                className={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === 'reports'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                البلاغات
              </button>
              <button
                onClick={() => setActiveTab('trash')}
                className={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === 'trash'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                سلة المحذوفات
              </button>
            </nav>
          </div>

          <div className="p-6">
            {loading && <div className="text-center py-8">جاري التحميل...</div>}

            {/* Dashboard Tab */}
            {activeTab === 'dashboard' && !loading && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-blue-50 rounded-lg p-6">
                  <h3 className="text-lg font-semibold text-gray-700 mb-2">إجمالي البلاغات</h3>
                  <p className="text-4xl font-bold text-blue-600">{stats.total}</p>
                </div>
                <div className="bg-green-50 rounded-lg p-6">
                  <h3 className="text-lg font-semibold text-gray-700 mb-2">البلاغات المغلقة</h3>
                  <p className="text-4xl font-bold text-green-600">{stats.closed}</p>
                </div>
                <div className="bg-orange-50 rounded-lg p-6">
                  <h3 className="text-lg font-semibold text-gray-700 mb-2">البلاغات المعلقة</h3>
                  <p className="text-4xl font-bold text-orange-600">{stats.pending}</p>
                </div>
              </div>
            )}

            {/* Reports Tab */}
            {activeTab === 'reports' && !loading && (
              <div>
                <div className="mb-4 flex justify-between items-center">
                  <h2 className="text-xl font-bold text-gray-900">البلاغات ({reports.length})</h2>
                  <Link
                    to="/reports/new"
                    className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors"
                  >
                    + إضافة بلاغ جديد
                  </Link>
                </div>
                
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">رقم البلاغ</th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">المحافظة</th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">الحالة</th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">تاريخ الاستلام</th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">الإجراءات</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {reports.map(report => (
                        <tr key={report.id}>
                          <td className="px-6 py-4 whitespace-nowrap">{report.report_number}</td>
                          <td className="px-6 py-4 whitespace-nowrap">{report.governorate}</td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className={`px-2 py-1 text-xs font-semibold rounded ${
                              report.status === 'تم الإصلاح' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
                            }`}>
                              {report.status}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {new Date(report.created_at).toLocaleDateString('en-GB')}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <button
                              onClick={() => navigate(`/reports/${report.id}`)}
                              className="text-blue-600 hover:text-blue-900 ml-4"
                            >
                              تعديل
                            </button>
                            <button
                              onClick={() => deleteReport(report.id)}
                              className="text-red-600 hover:text-red-900"
                            >
                              حذف
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Trash Tab */}
            {activeTab === 'trash' && !loading && (
              <div>
                <h2 className="text-xl font-bold text-gray-900 mb-4">سلة المحذوفات ({deletedReports.length})</h2>
                
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">رقم البلاغ</th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">المحافظة</th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">تاريخ الحذف</th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">الإجراءات</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {deletedReports.map(report => (
                        <tr key={report.id}>
                          <td className="px-6 py-4 whitespace-nowrap">{report.report_number}</td>
                          <td className="px-6 py-4 whitespace-nowrap">{report.governorate}</td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {report.deleted_at ? new Date(report.deleted_at).toLocaleDateString('en-GB') : '-'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <button
                              onClick={() => restoreReport(report.id)}
                              className="text-green-600 hover:text-green-900"
                            >
                              استعادة
                            </button>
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
