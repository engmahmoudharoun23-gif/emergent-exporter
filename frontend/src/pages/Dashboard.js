import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Layout from '../components/Layout';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function Dashboard({ user, onLogout }) {
  const [stats, setStats] = useState({ total: 0, byStatus: {}, byType: {}, byGovernorate: {} });
  const [analysis, setAnalysis] = useState(null);
  const [analyzingLoading, setAnalyzingLoading] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    try {
      const response = await axios.get(`${API}/reports`);
      const reports = response.data;
      const byStatus = {};
      const byType = {};
      const byGovernorate = {};
      reports.forEach(report => {
        byStatus[report.status] = (byStatus[report.status] || 0) + 1;
        byType[report.report_type] = (byType[report.report_type] || 0) + 1;
        byGovernorate[report.governorate] = (byGovernorate[report.governorate] || 0) + 1;
      });
      setStats({ total: reports.length, byStatus, byType, byGovernorate });
    } catch (error) {
      console.error('Failed to fetch reports:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyze = async () => {
    setAnalyzingLoading(true);
    try {
      const response = await axios.post(`${API}/reports/analyze`);
      setAnalysis(response.data);
    } catch (error) {
      console.error('Failed to analyze:', error);
      alert('حدث خطأ في التحليل');
    } finally {
      setAnalyzingLoading(false);
    }
  };

  if (loading) {
    return <Layout user={user} onLogout={onLogout}><div className="text-center py-12"><div className="text-xl text-gray-600">جاري التحميل...</div></div></Layout>;
  }

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="space-y-6">
        <h2 className="text-3xl font-bold text-gray-900">لوحة التحكم</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white rounded-lg shadow p-6">
            <p className="text-sm text-gray-600">إجمالي البلاغات</p>
            <p className="text-3xl font-bold text-blue-600">{stats.total}</p>
          </div>
          <div className="bg-white rounded-lg shadow p-6">
            <p className="text-sm text-gray-600">عدد الأنواع</p>
            <p className="text-3xl font-bold text-green-600">{Object.keys(stats.byType).length}</p>
          </div>
          <div className="bg-white rounded-lg shadow p-6">
            <p className="text-sm text-gray-600">عدد المحافظات</p>
            <p className="text-3xl font-bold text-purple-600">{Object.keys(stats.byGovernorate).length}</p>
          </div>
          <div className="bg-white rounded-lg shadow p-6">
            <p className="text-sm text-gray-600">عدد الحالات</p>
            <p className="text-3xl font-bold text-orange-600">{Object.keys(stats.byStatus).length}</p>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-xl font-bold text-gray-900 mb-4">تحليل ذكي بالذكاء الاصطناعي</h3>
          <button onClick={handleAnalyze} disabled={analyzingLoading || stats.total === 0} className="bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white px-6 py-3 rounded-lg font-medium transition-all disabled:opacity-50">
            {analyzingLoading ? 'جاري التحليل...' : 'إجراء تحليل ذكي للبلاغات'}
          </button>
          {analysis && <div className="mt-4 bg-gradient-to-r from-blue-50 to-purple-50 p-6 rounded-lg border border-blue-200"><h4 className="text-lg font-bold text-gray-900 mb-2">نتائج التحليل:</h4><div className="whitespace-pre-wrap text-gray-800">{analysis.analysis}</div></div>}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-4">البلاغات حسب الحالة</h3>
            <div className="space-y-3">{Object.entries(stats.byStatus).map(([status, count]) => <div key={status} className="flex items-center justify-between"><span className="text-gray-700">{status}</span><span className="text-gray-900 font-bold">{count}</span></div>)}</div>
          </div>
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-4">البلاغات حسب النوع</h3>
            <div className="space-y-3">{Object.entries(stats.byType).map(([type, count]) => <div key={type} className="flex items-center justify-between"><span className="text-gray-700">{type}</span><span className="text-gray-900 font-bold">{count}</span></div>)}</div>
          </div>
        </div>
      </div>
    </Layout>
  );
}

export default Dashboard;