import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Layout from '../components/Layout';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from 'recharts';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

const PROJECT_NAMES = {
  west: 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط',
  north: 'مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط',
  south: 'مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط'
};

function NewDashboard({ user, onLogout }) {
  const [loading, setLoading] = useState(true);
  const [projectsStats, setProjectsStats] = useState({
    west: { total: 0, fixed: 0, asphaltRemaining: 0, licensed: 0, unlicensed: 0 },
    north: { total: 0, fixed: 0, asphaltRemaining: 0, licensed: 0, unlicensed: 0 },
    south: { total: 0, fixed: 0, asphaltRemaining: 0, licensed: 0, unlicensed: 0 }
  });
  const [selectedMonth, setSelectedMonth] = useState('');
  const [monthlyStats, setMonthlyStats] = useState({
    west: { terrestrial: 0, tile: 0, asphalt: 0 },
    north: { terrestrial: 0, tile: 0, asphalt: 0 },
    south: { terrestrial: 0, tile: 0, asphalt: 0 }
  });

  useEffect(() => {
    fetchProjectsData();
  }, [selectedMonth]);

  const fetchProjectsData = async () => {
    setLoading(true);
    try {
      const promises = [
        axios.get(`${API}/reports?project=${encodeURIComponent(PROJECT_NAMES.west)}`),
        axios.get(`${API}/reports?project=${encodeURIComponent(PROJECT_NAMES.north)}`),
        axios.get(`${API}/reports?project=${encodeURIComponent(PROJECT_NAMES.south)}`)
      ];

      const [westRes, northRes, southRes] = await Promise.all(promises);
      
      const calculateStats = (reports) => {
        let filtered = reports;
        if (selectedMonth) {
          filtered = reports.filter(r => {
            const date = new Date(r.created_at);
            return date.toISOString().substring(0, 7) === selectedMonth;
          });
        }

        const total = filtered.length;
        const fixed = filtered.filter(r => r.status === 'تم الإصلاح').length;
        const asphaltRemaining = filtered.filter(r => r.status === 'تم الإصلاح-ومتبقي الأسفلت').length;
        
        // حساب الرخص الصادرة وغير الصادرة للأسفلت
        const asphaltReports = filtered.filter(r => r.status === 'تم الإصلاح-ومتبقي الأسفلت');
        const licensed = asphaltReports.filter(r => r.asphalt_license_issued).length;
        const unlicensed = asphaltReports.filter(r => !r.asphalt_license_issued).length;

        const terrestrial = filtered.filter(r => r.report_type === 'ترابي').length;
        const tile = filtered.filter(r => r.report_type === 'بلاط').length;
        const asphalt = filtered.filter(r => r.report_type === 'أسفلت').length;

        return { total, fixed, asphaltRemaining, licensed, unlicensed, terrestrial, tile, asphalt };
      };

      const westStats = calculateStats(westRes.data);
      const northStats = calculateStats(northRes.data);
      const southStats = calculateStats(southRes.data);

      setProjectsStats({
        west: westStats,
        north: northStats,
        south: southStats
      });

      setMonthlyStats({
        west: { terrestrial: westStats.terrestrial, tile: westStats.tile, asphalt: westStats.asphalt },
        north: { terrestrial: northStats.terrestrial, tile: northStats.tile, asphalt: northStats.asphalt },
        south: { terrestrial: southStats.terrestrial, tile: southStats.tile, asphalt: southStats.asphalt }
      });
    } catch (error) {
      console.error('Failed to fetch projects data:', error);
    } finally {
      setLoading(false);
    }
  };

  const ProjectCard = ({ title, stats, projectKey }) => (
    <div className="bg-white rounded-xl shadow-lg p-6 border-t-4 border-blue-600">
      <h3 className="text-xl font-bold text-gray-900 mb-6 pb-3 border-b border-gray-200">
        {title}
      </h3>
      
      <div className="space-y-4">
        {/* إجمالي البلاغات */}
        <div className="bg-blue-50 rounded-lg p-4">
          <div className="flex justify-between items-center">
            <span className="text-sm font-medium text-gray-700">إجمالي البلاغات</span>
            <span className="text-2xl font-bold text-blue-600">{stats.total}</span>
          </div>
        </div>

        {/* البلاغات المصلحة */}
        <div className="bg-green-50 rounded-lg p-4">
          <div className="flex justify-between items-center">
            <span className="text-sm font-medium text-gray-700">عدد البلاغات التي تم إصلاحها</span>
            <span className="text-2xl font-bold text-green-600">{stats.fixed}</span>
          </div>
        </div>

        {/* البلاغات المتبقي الأسفلت */}
        <div className="bg-yellow-50 rounded-lg p-4">
          <div className="flex justify-between items-center">
            <span className="text-sm font-medium text-gray-700">عدد البلاغات المتبقي الأسفلت</span>
            <span className="text-2xl font-bold text-yellow-600">{stats.asphaltRemaining}</span>
          </div>
        </div>

        {/* الرخص الصادرة */}
        <div className="bg-purple-50 rounded-lg p-4">
          <div className="flex justify-between items-center">
            <span className="text-sm font-medium text-gray-700">عدد الرخص الصادرة لبلاغات الأسفلت</span>
            <span className="text-2xl font-bold text-purple-600">{stats.licensed}</span>
          </div>
        </div>

        {/* الرخص غير الصادرة */}
        <div className="bg-red-50 rounded-lg p-4">
          <div className="flex justify-between items-center">
            <span className="text-sm font-medium text-gray-700">عدد الرخص الغير صادرة لبلاغات الأسفلت</span>
            <span className="text-2xl font-bold text-red-600">{stats.unlicensed}</span>
          </div>
        </div>

        {/* البلاغات حسب النوع للشهر */}
        {selectedMonth && (
          <div className="bg-gray-50 rounded-lg p-4 mt-4">
            <p className="text-sm font-medium text-gray-700 mb-3">البلاغات حسب النوع للشهر المحدد:</p>
            <div className="grid grid-cols-3 gap-2">
              <div className="text-center">
                <div className="text-xs text-gray-600">ترابي</div>
                <div className="text-lg font-bold text-gray-900">{monthlyStats[projectKey].terrestrial}</div>
              </div>
              <div className="text-center">
                <div className="text-xs text-gray-600">بلاط</div>
                <div className="text-lg font-bold text-gray-900">{monthlyStats[projectKey].tile}</div>
              </div>
              <div className="text-center">
                <div className="text-xs text-gray-600">أسفلت</div>
                <div className="text-lg font-bold text-gray-900">{monthlyStats[projectKey].asphalt}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (loading) {
    return (
      <Layout user={user} onLogout={onLogout}>
        <div className="flex items-center justify-center h-96">
          <div className="text-xl text-gray-600">جاري التحميل...</div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">لوحة التحكم</h1>
              <p className="text-gray-600 mt-1">نظام إدارة البلاغات المستلمة على WFM</p>
            </div>
            
            {/* Month Filter */}
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium text-gray-700">اختيار الشهر:</label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {selectedMonth && (
                <button
                  onClick={() => setSelectedMonth('')}
                  className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors"
                >
                  إلغاء
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Projects Statistics */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <ProjectCard 
            title="مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط"
            stats={projectsStats.west}
            projectKey="west"
          />
          <ProjectCard 
            title="مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط"
            stats={projectsStats.north}
            projectKey="north"
          />
          <ProjectCard 
            title="مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط"
            stats={projectsStats.south}
            projectKey="south"
          />
        </div>
      </div>
    </Layout>
  );
}

export default NewDashboard;
