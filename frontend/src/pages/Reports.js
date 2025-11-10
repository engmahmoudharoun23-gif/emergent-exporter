import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function Reports({ user, onLogout }) {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: '', governorate: '', report_type: '', status: '', date_from: '', date_to: '' });
  const navigate = useNavigate();

  useEffect(() => {
    fetchReports();
  }, [filters]);

  const fetchReports = async () => {
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => { if (value) params.append(key, value); });
      const response = await axios.get(`${API}/reports?${params}`);
      setReports(response.data);
    } catch (error) {
      console.error('Failed to fetch reports:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا البلاغ؟')) return;
    try {
      await axios.delete(`${API}/reports/${id}`);
      fetchReports();
    } catch (error) {
      console.error('Failed to delete report:', error);
      alert('حدث خطأ في حذف البلاغ');
    }
  };

  const handleExport = async (format) => {
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => { if (value) params.append(key, value); });
      const response = await axios.get(`${API}/reports/export/${format}?${params}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `reports.${format === 'excel' ? 'xlsx' : 'pdf'}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Failed to export:', error);
      alert('حدث خطأ في التصدير');
    }
  };

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-3xl font-bold text-gray-900">البلاغات</h2>
          <Link to="/reports/new" className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-medium transition-colors">+ إضافة بلاغ جديد</Link>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4">البحث والفلترة</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input type="text" placeholder="رقم البلاغ أو رقم الرخصة" value={filters.search} onChange={(e) => setFilters({...filters, search: e.target.value})} className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
            <input type="text" placeholder="المحافظة" value={filters.governorate} onChange={(e) => setFilters({...filters, governorate: e.target.value})} className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
            <select value={filters.report_type} onChange={(e) => setFilters({...filters, report_type: e.target.value})} className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"><option value="">نوع البلاغ</option><option value="ترابي">ترابي</option><option value="بلاط">بلاط</option><option value="إسفلت">إسفلت</option></select>
            <select value={filters.status} onChange={(e) => setFilters({...filters, status: e.target.value})} className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"><option value="">الحالة</option><option value="تم الإصلاح">تم الإصلاح</option><option value="تم الإصلاح-ومتبقي الأسفلت">تم الإصلاح-ومتبقي الأسفلت</option></select>
            <input type="date" value={filters.date_from} onChange={(e) => setFilters({...filters, date_from: e.target.value})} className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="من تاريخ" />
            <input type="date" value={filters.date_to} onChange={(e) => setFilters({...filters, date_to: e.target.value})} className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="إلى تاريخ" />
          </div>
          <div className="mt-4 flex gap-2">
            <button onClick={() => handleExport('excel')} className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">تصدير Excel</button>
            <button onClick={() => handleExport('pdf')} className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">تصدير PDF</button>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50"><tr><th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">المحافظة</th><th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">رقم البلاغ</th><th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">رقم الرخصة</th><th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">التاريخ</th><th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">الحالة</th><th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">نوع البلاغ</th><th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">إجراءات</th></tr></thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? <tr><td colSpan="7" className="px-6 py-4 text-center text-gray-500">جاري التحميل...</td></tr> : reports.length === 0 ? <tr><td colSpan="7" className="px-6 py-4 text-center text-gray-500">لا توجد بلاغات</td></tr> : reports.map(report => <tr key={report.id}><td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{report.governorate}</td><td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{report.report_number}</td><td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{report.license_number}</td><td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{new Date(report.report_date).toLocaleDateString('ar-SA')}</td><td className="px-6 py-4 whitespace-nowrap text-sm"><span className="px-2 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-800">{report.status}</span></td><td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{report.report_type}</td><td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2 space-x-reverse"><button onClick={() => navigate(`/reports/edit/${report.id}`)} className="text-blue-600 hover:text-blue-900">تعديل</button><button onClick={() => handleDelete(report.id)} className="text-red-600 hover:text-red-900">حذف</button></td></tr>)}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Layout>
  );
}

export default Reports;