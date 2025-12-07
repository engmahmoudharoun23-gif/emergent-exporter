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

// Project Card Component
const ProjectCard = ({ title, stats, projectKey }) => (
  <div className="bg-white rounded-xl shadow-lg p-6 border-t-4 border-blue-600">
    <h3 className="text-xl font-bold text-gray-900 mb-6 pb-3 border-b border-gray-200">
      {title}
    </h3>
    
    <div className="space-y-4">
      {/* البلاغات المتبقي الأسفلت */}
      <div className="bg-yellow-50 rounded-lg p-4">
        <div className="flex justify-between items-center">
          <span className="text-sm font-medium text-gray-700">عدد البلاغات بانتظار الأسفلت</span>
          <span className="text-2xl font-bold text-yellow-600">{stats.asphaltRemaining}</span>
        </div>
      </div>

      {/* الرخص الصادرة */}
      <div className="bg-green-50 rounded-lg p-4">
        <div className="flex justify-between items-center">
          <span className="text-sm font-medium text-gray-700">عدد الرخص الصادرة لبلاغات الأسفلت</span>
          <span className="text-2xl font-bold text-green-600">{stats.licensed}</span>
        </div>
      </div>

      {/* الرخص غير الصادرة */}
      <div className="bg-red-50 rounded-lg p-4">
        <div className="flex justify-between items-center">
          <span className="text-sm font-medium text-gray-700">عدد الرخص الغير صادرة لبلاغات الأسفلت</span>
          <span className="text-2xl font-bold text-red-600">{stats.unlicensed}</span>
        </div>
      </div>

      {/* الرخص الصادرة للبلاط */}
      <div className="bg-teal-50 rounded-lg p-4">
        <div className="flex justify-between items-center">
          <span className="text-sm font-medium text-gray-700">عدد الرخص الصادرة لبلاغات البلاط</span>
          <span className="text-2xl font-bold text-teal-600">{stats.tile_licensed}</span>
        </div>
      </div>

      {/* الرخص غير الصادرة للبلاط */}
      <div className="bg-orange-50 rounded-lg p-4">
        <div className="flex justify-between items-center">
          <span className="text-sm font-medium text-gray-700">عدد الرخص الغير صادرة لبلاغات البلاط</span>
          <span className="text-2xl font-bold text-orange-600">{stats.tile_unlicensed}</span>
        </div>
      </div>

      {/* البلاغات المصلحة حسب النوع - دائماً */}
      <div className="mt-6 pt-4 border-t border-gray-200">
        <h4 className="text-lg font-semibold text-gray-800 mb-4">البلاغات المصلحة حسب النوع</h4>
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-gradient-to-br from-amber-100 to-amber-200 rounded-lg p-3 text-center">
            <div className="text-sm font-medium text-gray-600 mb-2">ترابي</div>
            <div className="text-xl font-bold text-amber-800">{stats.terrestrial}</div>
          </div>
          <div className="bg-gradient-to-br from-purple-100 to-purple-200 rounded-lg p-3 text-center">
            <div className="text-sm font-medium text-gray-600 mb-2">بلاط</div>
            <div className="text-xl font-bold text-purple-800">{stats.tile}</div>
          </div>
          <div className="bg-gradient-to-br from-gray-700 to-gray-900 rounded-lg p-3 text-center">
            <div className="text-sm font-medium text-white mb-2">أسفلت</div>
            <div className="text-xl font-bold text-white">{stats.asphalt}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

function NewDashboard({ user, onLogout }) {
  const [loading, setLoading] = useState(true);
  const [projectsStats, setProjectsStats] = useState({
    west: { total: 0, fixed: 0, asphaltRemaining: 0, licensed: 0, unlicensed: 0, tile_licensed: 0, tile_unlicensed: 0 },
    north: { total: 0, fixed: 0, asphaltRemaining: 0, licensed: 0, unlicensed: 0, tile_licensed: 0, tile_unlicensed: 0 },
    south: { total: 0, fixed: 0, asphaltRemaining: 0, licensed: 0, unlicensed: 0, tile_licensed: 0, tile_unlicensed: 0 }
  });
  const [selectedMonth, setSelectedMonth] = useState('');
  
  // States for 48-hour reports filter
  const [selectedProject24h, setSelectedProject24h] = useState('');
  const [selectedGovernorate24h, setSelectedGovernorate24h] = useState('');
  const [reports24hCount, setReports24hCount] = useState(0);
  const [reports24hList, setReports24hList] = useState([]);
  const [loading24h, setLoading24h] = useState(false);
  const [availableGovernorates, setAvailableGovernorates] = useState([]);
  const [showReports24h, setShowReports24h] = useState(false);
  
  const [monthlyStats, setMonthlyStats] = useState({
    west: { terrestrial: 0, tile: 0, asphalt: 0 },
    north: { terrestrial: 0, tile: 0, asphalt: 0 },
    south: { terrestrial: 0, tile: 0, asphalt: 0 }
  });
  const [last48HoursCounts, setLast48HoursCounts] = useState({});
  const [governorate48hBadges, setGovernorate48hBadges] = useState([]);
  
  // States for trash (deleted reports)
  const [deletedReports, setDeletedReports] = useState([]);
  const [loadingTrash, setLoadingTrash] = useState(false);

  useEffect(() => {
    fetchProjectsData();
    fetchLast48HoursCounts();
    fetchGovernorate48hBadges();
    fetchDeletedReports();
  }, [selectedMonth]);
  
  // تحديث الأيقونات كل 10 ثوان
  useEffect(() => {
    const interval = setInterval(() => {
      fetchGovernorate48hBadges();
    }, 10000); // كل 10 ثوان
    
    return () => clearInterval(interval);
  }, []);
  
  // Fetch 48-hour reports count
  // جلب أيقونات المحافظات مع العدد في آخر 48 ساعة
  const fetchGovernorate48hBadges = async () => {
    try {
      // جلب المشاريع المتاحة للمستخدم
      const defaultProjects = [
        'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط',
        'مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط',
        'مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط'
      ];
      
      const userProjects = user.projects && user.projects.length > 0 
        ? user.projects 
        : defaultProjects;
      
      const allBadges = [];
      
      // جلب البيانات لكل مشروع
      for (const project of userProjects) {
        const response = await axios.get(`${API}/reports/governorate-48h-counts?project=${encodeURIComponent(project)}`);
        const data = response.data || [];
        
        // إضافة اسم المشروع لكل محافظة
        data.forEach(item => {
          allBadges.push({
            ...item,
            project: project
          });
        });
      }
      
      // ترتيب حسب العدد تنازلياً
      allBadges.sort((a, b) => b.count - a.count);
      
      setGovernorate48hBadges(allBadges);
    } catch (error) {
      console.error('Failed to fetch governorate 48h badges:', error);
    }
  };

  const fetch24hReportsCount = async () => {
    console.log('🔍 fetch24hReportsCount called:', {
      project: selectedProject24h,
      governorate: selectedGovernorate24h
    });
    
    if (!selectedProject24h || !selectedGovernorate24h) {
      console.log('⚠️ Missing project or governorate, setting count to 0');
      setReports24hCount(0);
      setReports24hList([]);
      return;
    }
    
    setLoading24h(true);
    try {
      // استخدام endpoint مخصص لآخر 48 ساعة (بناءً على created_at timestamp)
      const params = new URLSearchParams({
        project: selectedProject24h,
        governorate: selectedGovernorate24h
      });
      
      console.log('📡 Making API call:', `${API}/reports/last-48-hours-list?${params.toString()}`);
      
      const response = await axios.get(`${API}/reports/last-48-hours-list?${params.toString()}`);
      
      console.log('📦 API Response:', response.data);
      
      const reports = response.data.reports || [];
      const count = reports.length;
      
      console.log('✅ Setting count to:', count);
      setReports24hCount(count);
      setReports24hList(reports);
    } catch (error) {
      console.error('❌ Failed to fetch 24h reports:', error);
      setReports24hCount(0);
      setReports24hList([]);
    } finally {
      setLoading24h(false);
    }
  };
  
  useEffect(() => {
    fetch24hReportsCount();
  }, [selectedProject24h, selectedGovernorate24h]);
  
  // Export 48-hour reports to Excel
  const handleExport24hReports = async () => {
    if (!selectedProject24h || !selectedGovernorate24h) {
      alert('الرجاء اختيار المشروع والمحافظة أولاً');
      return;
    }
    
    try {
      const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
      const params = new URLSearchParams({
        project: selectedProject24h,
        governorate: selectedGovernorate24h,
        date_from: twentyFourHoursAgo
      });
      
      const response = await axios.get(`${API}/reports/export/excel?${params.toString()}`, {
        responseType: 'blob'
      });
      
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `بلاغات_48ساعة_${selectedGovernorate24h}_${new Date().toLocaleDateString('en-GB')}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Failed to export 24h reports:', error);
      alert('حدث خطأ أثناء تصدير البلاغات');
    }
  };
  
  // Get available projects based on user role
  const getAvailableProjects = () => {
    console.log('getAvailableProjects - user:', user.role, user.username, user.projects);
    
    // Admin sees all projects
    if (user.role === 'admin') {
      return [
        { value: PROJECT_NAMES.west, label: 'المشروع الغربي' },
        { value: PROJECT_NAMES.north, label: 'المشروع الشمالي' },
        { value: PROJECT_NAMES.south, label: 'المشروع الجنوبي' }
      ];
    }
    
    // All other users (Level 2 and Level 3) see only their assigned projects
    if (user.projects && user.projects.length > 0) {
      const projectMapping = {
        [PROJECT_NAMES.west]: 'المشروع الغربي',
        [PROJECT_NAMES.north]: 'المشروع الشمالي',
        [PROJECT_NAMES.south]: 'المشروع الجنوبي'
      };
      
      return user.projects.map(proj => ({
        value: proj,
        label: projectMapping[proj] || proj
      }));
    }
    
    console.log('No projects available for user');
    return [];
  };
  
  // Fetch governorates from database based on selected project
  const fetchGovernorates = async (project) => {
    if (!project) {
      console.log('No project selected, clearing governorates');
      setAvailableGovernorates([]);
      return;
    }
    
    console.log('Fetching governorates for project:', project);
    
    try {
      const response = await axios.get(`${API}/governorates?project=${encodeURIComponent(project)}`);
      console.log('✅ Fetched governorates from DB:', response.data);
      setAvailableGovernorates(response.data);
    } catch (error) {
      console.error('❌ Failed to fetch governorates:', error);
      console.error('Error details:', error.response?.data);
      setAvailableGovernorates([]);
    }
  };
  
  // Fetch governorates when project changes
  useEffect(() => {
    console.log('useEffect triggered - selectedProject24h:', selectedProject24h);
    if (selectedProject24h) {
      fetchGovernorates(selectedProject24h);
    } else {
      setAvailableGovernorates([]);
    }
  }, [selectedProject24h]);

  const fetchLast48HoursCounts = async () => {
    try {
      const response = await axios.get(`${API}/reports/governorate-48h-counts`);
      setLast48HoursCounts(response.data);
    } catch (error) {
      console.error('Error fetching 48 hours counts:', error);
    }
  };
  
  // Fetch deleted reports
  const fetchDeletedReports = async () => {
    setLoadingTrash(true);
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API}/reports-trash`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setDeletedReports(response.data || []);
    } catch (error) {
      console.error('Error fetching deleted reports:', error);
      setDeletedReports([]);
    } finally {
      setLoadingTrash(false);
    }
  };
  
  // Restore deleted report
  const handleRestoreReport = async (reportId) => {
    if (!window.confirm('هل تريد استرداد هذا البلاغ؟')) return;
    try {
      const token = localStorage.getItem('token');
      await axios.post(`${API}/reports-trash/${reportId}/restore`, {}, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      alert('✅ تم استرداد البلاغ بنجاح');
      fetchDeletedReports();
    } catch (error) {
      console.error('Error restoring report:', error);
      alert('❌ حدث خطأ في استرداد البلاغ');
    }
  };
  
  // Permanently delete report
  const handlePermanentDelete = async (reportId) => {
    if (!window.confirm('⚠️ هل أنت متأكد من حذف هذا البلاغ نهائياً؟ لا يمكن استرجاعه!')) return;
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API}/reports-trash/${reportId}/permanent`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      alert('✅ تم حذف البلاغ نهائياً');
      fetchDeletedReports();
    } catch (error) {
      console.error('Error deleting report:', error);
      alert('❌ حدث خطأ في حذف البلاغ');
    }
  };

  const fetchProjectsData = async () => {
    setLoading(true);
    try {
      // تحديد المشاريع حسب صلاحيات المستخدم
      let projectsToFetch = [];
      
      if (user.projects && user.projects.length > 0) {
        // المستخدم لديه مشاريع محددة
        projectsToFetch = user.projects;
      } else {
        // Admin بدون مشاريع محددة - يرى كل شيء
        projectsToFetch = Object.values(PROJECT_NAMES);
      }
      
      // استخدام endpoint الإحصائيات الجديد - أسرع بكثير!
      const monthParam = selectedMonth ? `&month=${selectedMonth}` : '';
      const promises = projectsToFetch.map(project => 
        axios.get(`${API}/reports/stats?project=${encodeURIComponent(project)}${monthParam}`)
      );

      const responses = await Promise.all(promises);
      
      // ربط النتائج بالمشاريع
      const results = {};
      projectsToFetch.forEach((project, index) => {
        if (project === PROJECT_NAMES.west) results.west = responses[index].data;
        else if (project === PROJECT_NAMES.north) results.north = responses[index].data;
        else if (project === PROJECT_NAMES.south) results.south = responses[index].data;
      });
      
      const westRes = results.west || {};
      const northRes = results.north || {};
      const southRes = results.south || {};
      
      // الإحصائيات تأتي جاهزة من الـ backend - لا حاجة لحسابها!
      const westStats = {
        total: westRes.total || 0,
        fixed: westRes.fixed || 0,
        asphaltRemaining: westRes.asphalt_remaining || 0,
        licensed: westRes.licensed || 0,
        unlicensed: westRes.unlicensed || 0,
        tile_licensed: westRes.tile_licensed || 0,
        tile_unlicensed: westRes.tile_unlicensed || 0,
        terrestrial: westRes.terrestrial || 0,
        tile: westRes.tile || 0,
        asphalt: westRes.asphalt || 0
      };
      
      const northStats = {
        total: northRes.total || 0,
        fixed: northRes.fixed || 0,
        asphaltRemaining: northRes.asphalt_remaining || 0,
        licensed: northRes.licensed || 0,
        unlicensed: northRes.unlicensed || 0,
        tile_licensed: northRes.tile_licensed || 0,
        tile_unlicensed: northRes.tile_unlicensed || 0,
        terrestrial: northRes.terrestrial || 0,
        tile: northRes.tile || 0,
        asphalt: northRes.asphalt || 0
      };
      
      const southStats = {
        total: southRes.total || 0,
        fixed: southRes.fixed || 0,
        asphaltRemaining: southRes.asphalt_remaining || 0,
        licensed: southRes.licensed || 0,
        unlicensed: southRes.unlicensed || 0,
        tile_licensed: southRes.tile_licensed || 0,
        tile_unlicensed: southRes.tile_unlicensed || 0,
        terrestrial: southRes.terrestrial || 0,
        tile: southRes.tile || 0,
        asphalt: southRes.asphalt || 0
      };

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

  if (loading) {
    return (
      <Layout user={user} onLogout={onLogout}>
        <div className="flex items-center justify-center h-96">
          <div className="text-xl text-gray-600">جاري التحميل...</div>
        </div>
      </Layout>
    );
  }

  // تحضير بيانات الرسوم البيانية
  // Admin يرى جميع المشاريع، باقي المستخدمين يرون مشاريعهم فقط
  const getProjectChartData = () => {
    const allData = [
      { name: 'المشروع الغربي', total: projectsStats.west.total, fixed: projectsStats.west.fixed, asphaltRemaining: projectsStats.west.asphaltRemaining, key: PROJECT_NAMES.west },
      { name: 'المشروع الشمالي', total: projectsStats.north.total, fixed: projectsStats.north.fixed, asphaltRemaining: projectsStats.north.asphaltRemaining, key: PROJECT_NAMES.north },
      { name: 'المشروع الجنوبي', total: projectsStats.south.total, fixed: projectsStats.south.fixed, asphaltRemaining: projectsStats.south.asphaltRemaining, key: PROJECT_NAMES.south }
    ];
    
    // إذا كان المستخدم لديه مشاريع محددة، عرض تلك المشاريع فقط
    if (user.projects && user.projects.length > 0) {
      return allData.filter(item => user.projects.includes(item.key));
    }
    
    // Admin يرى كل شيء
    return allData;
  };
  
  const chartData = getProjectChartData();
  const pieData = chartData.map(item => ({ name: item.name, value: item.total }));

  // حساب مؤشرات الأداء KPIs
  const totalReports = projectsStats.west.total + projectsStats.north.total + projectsStats.south.total;
  const totalFixed = projectsStats.west.fixed + projectsStats.north.fixed + projectsStats.south.fixed;
  const completionRate = totalReports > 0 ? ((totalFixed / totalReports) * 100).toFixed(1) : 0;
  
  const totalLicensed = projectsStats.west.licensed + projectsStats.north.licensed + projectsStats.south.licensed;
  const totalAsphaltRemaining = projectsStats.west.asphaltRemaining + projectsStats.north.asphaltRemaining + projectsStats.south.asphaltRemaining;
  const licenseRate = totalAsphaltRemaining > 0 ? ((totalLicensed / totalAsphaltRemaining) * 100).toFixed(1) : 0;

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header - Responsive */}
        <div className="bg-white rounded-lg shadow-md p-3 sm:p-4 md:p-6">
          <div className="flex flex-col lg:flex-row justify-between items-start gap-4 lg:gap-6">
            <div className="flex-1 w-full">
              <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900">لوحة التحكم</h1>
              <p className="text-sm sm:text-base text-gray-600 mt-1">نظام إدارة البلاغات المستلمة من WFM</p>
              <div className="mt-3 p-2 sm:p-3 bg-blue-50 rounded-lg border-r-4 border-blue-600">
                <p className="text-xs sm:text-sm font-semibold text-gray-700">الاستشاري: مكتب بيت الخبرة للاستشارات الهندسية</p>
                <p className="text-xs sm:text-sm text-gray-600 mt-1">مدير المشاريع: <span className="font-bold text-blue-700">المهندس أحمد عبيدات</span></p>
              </div>
            </div>
            
            {/* 24-Hour Reports Filter Section - Responsive */}
            <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-3 sm:p-4 border-2 border-orange-300 shadow-md w-full lg:w-auto">
              <h3 className="text-sm sm:text-base font-bold text-orange-800 mb-3 flex items-center gap-2">
                <span>🕐</span>
                <span>بلاغات آخر 48 ساعة</span>
              </h3>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
                {/* Project Selection */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">المشروع:</label>
                  <select
                    value={selectedProject24h}
                    onChange={(e) => {
                      setSelectedProject24h(e.target.value);
                      setSelectedGovernorate24h('');
                    }}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs"
                  >
                    <option value="">اختر المشروع</option>
                    {getAvailableProjects().map(proj => (
                      <option key={proj.value} value={proj.value}>{proj.label}</option>
                    ))}
                  </select>
                </div>
                
                {/* Governorate Selection */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">المحافظة: ({availableGovernorates.length})</label>
                  <select
                    value={selectedGovernorate24h}
                    onChange={(e) => setSelectedGovernorate24h(e.target.value)}
                    disabled={!selectedProject24h || availableGovernorates.length === 0}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs disabled:bg-gray-100 disabled:cursor-not-allowed"
                  >
                    <option value="">اختر المحافظة</option>
                    {availableGovernorates.map(gov => (
                      <option key={gov} value={gov}>{gov}</option>
                    ))}
                  </select>
                  {selectedProject24h && availableGovernorates.length === 0 && (
                    <p className="text-xs text-red-600 mt-1">لا توجد محافظات لهذا المشروع</p>
                  )}
                </div>
                
                {/* Reports Count Display */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">عدد البلاغات:</label>
                  <div className="bg-white rounded-lg px-2 py-1.5 border-2 border-orange-300 text-center">
                    <span className="text-xl font-bold text-orange-600">
                      {loading24h ? '...' : reports24hCount}
                    </span>
                  </div>
                </div>
                
                {/* Action Buttons */}
                <div className="flex flex-col gap-2">
                  <button
                    onClick={() => setShowReports24h(!showReports24h)}
                    disabled={!selectedProject24h || !selectedGovernorate24h || reports24hCount === 0}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1 disabled:bg-gray-400 disabled:cursor-not-allowed"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                    <span>{showReports24h ? 'إخفاء' : 'عرض'}</span>
                  </button>
                  <button
                    onClick={handleExport24hReports}
                    disabled={!selectedProject24h || !selectedGovernorate24h || reports24hCount === 0}
                    className="w-full bg-green-600 hover:bg-green-700 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1 disabled:bg-gray-400 disabled:cursor-not-allowed"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <span>تصدير</span>
                  </button>
                </div>
              </div>
              
              {/* جدول عرض البلاغات */}
              {showReports24h && reports24hList.length > 0 && (
                <div className="mt-4 border-t-2 border-orange-300 pt-3">
                  <h4 className="text-xs font-semibold text-gray-700 mb-2">
                    البلاغات ({reports24hList.length})
                  </h4>
                  <div className="max-h-60 overflow-y-auto bg-white rounded-lg border border-gray-300">
                    <table className="min-w-full text-xs">
                      <thead className="bg-gray-100 sticky top-0">
                        <tr>
                          <th className="px-2 py-1 text-right font-semibold text-gray-700">رقم البلاغ</th>
                          <th className="px-2 py-1 text-right font-semibold text-gray-700">المحافظة</th>
                          <th className="px-2 py-1 text-right font-semibold text-gray-700">الحالة</th>
                          <th className="px-2 py-1 text-right font-semibold text-gray-700">التاريخ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reports24hList.map((report, index) => (
                          <tr key={report.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                            <td className="px-2 py-1 text-gray-900">{report.report_number}</td>
                            <td className="px-2 py-1 text-gray-700">{report.governorate}</td>
                            <td className="px-2 py-1">
                              <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                                report.status === 'تم الإصلاح' ? 'bg-green-100 text-green-800' :
                                report.status === 'بانتظار الأسفلت' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-red-100 text-red-800'
                              }`}>
                                {report.status}
                              </span>
                            </td>
                            <td className="px-2 py-1 text-gray-600">
                              {new Date(report.created_at).toLocaleDateString('en-GB')}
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

        {/* قسم سلة المحذوفات */}
        <div className="bg-white rounded-xl shadow-lg p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-gray-900 flex items-center">
              <svg className="w-8 h-8 text-red-600 ml-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              سلة المحذوفات
            </h2>
            <button
              onClick={fetchDeletedReports}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              تحديث
            </button>
          </div>

          {loadingTrash ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
              <p className="text-gray-600 mt-4">جاري التحميل...</p>
            </div>
          ) : deletedReports.length === 0 ? (
            <div className="text-center py-12">
              <svg className="w-16 h-16 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
              </svg>
              <p className="text-gray-600 text-lg">لا توجد بلاغات محذوفة</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">رقم البلاغ</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">المحافظة</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">المشروع</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">حُذف بواسطة</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">تاريخ الحذف</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {deletedReports.map((report) => (
                    <tr key={report.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-blue-600">
                        {report.report_number}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        {report.governorate}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        {report.project}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span className="flex items-center text-red-600 font-medium">
                          <svg className="w-4 h-4 ml-1" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                          </svg>
                          {report.deleted_by_name || 'غير معروف'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        {report.deleted_at ? new Date(report.deleted_at).toLocaleString('ar-SA', {
                          year: 'numeric',
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit'
                        }) : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleRestoreReport(report.id)}
                            className="bg-green-600 hover:bg-green-700 text-white px-3 py-1 rounded text-xs font-medium transition-colors"
                            title="استرداد البلاغ"
                          >
                            استرداد
                          </button>
                          <button
                            onClick={() => handlePermanentDelete(report.id)}
                            className="bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded text-xs font-medium transition-colors"
                            title="حذف نهائي"
                          >
                            حذف نهائي
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* أيقونات المحافظات - بلاغات آخر 48 ساعة */}
        {governorate48hBadges.length > 0 && (
          <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-lg shadow-md p-4 border border-green-200">
            <h3 className="text-base font-bold text-green-800 mb-3 flex items-center gap-2">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
              </svg>
              <span>المحافظات - بلاغات آخر 48 ساعة</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              {governorate48hBadges.slice(0, 15).map((badge, index) => (
                <div 
                  key={`${badge.governorate}-${index}`}
                  className="inline-flex items-center gap-2 bg-white px-4 py-2 rounded-full border-2 border-green-400 shadow-sm hover:shadow-md transition-all hover:scale-105"
                >
                  <svg className="w-4 h-4 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                  </svg>
                  <span className="text-sm font-semibold text-gray-900">{badge.governorate}</span>
                  <span className="inline-flex items-center justify-center min-w-[24px] h-6 px-2 text-xs font-bold text-white bg-gradient-to-r from-green-600 to-green-700 rounded-full shadow-sm">
                    {badge.count}
                  </span>
                </div>
              ))}
              {governorate48hBadges.length > 15 && (
                <div className="inline-flex items-center gap-1 px-4 py-2 text-sm text-gray-600 font-medium">
                  <span>+{governorate48hBadges.length - 15} محافظة أخرى</span>
                </div>
              )}
            </div>
            <div className="mt-3 pt-3 border-t border-green-200">
              <p className="text-xs text-gray-600 flex items-center gap-2">
                <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>يتم تحديث العدد تلقائياً كل 10 ثوان • الحساب بناءً على وقت الإضافة الفعلي</span>
              </p>
            </div>
          </div>
        )}

        {/* Header with Month Filter */}
        <div className="bg-white rounded-lg shadow-md p-4">
          <div className="flex flex-col lg:flex-row justify-between items-start gap-4 lg:gap-6">
            {/* Month Filter - Responsive */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 w-full lg:w-auto">
              <label className="text-xs sm:text-sm font-medium text-gray-700">اختيار الشهر:</label>
              <div className="flex gap-2 w-full sm:w-auto">
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="px-2 sm:px-4 py-1.5 sm:py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm flex-1 sm:flex-none"
                />
                {selectedMonth && (
                  <button
                    onClick={() => setSelectedMonth('')}
                    className="px-3 sm:px-4 py-1.5 sm:py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors text-sm"
                  >
                    إلغاء
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* KPIs - مؤشرات الأداء حسب المشاريع - Responsive */}
        {/* يعرض Admin جميع المشاريع، والمستويات الأخرى تعرض مشاريعها فقط */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {/* بطاقة المشروع الغربي */}
          {(user.role === 'admin' || 
            (user.projects && user.projects.includes('مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط'))) && (
            <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-lg shadow-lg p-4 sm:p-6 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs sm:text-sm opacity-90">إجمالي بلاغات المشروع الغربي</p>
                  <p className="text-2xl sm:text-3xl font-bold mt-1 sm:mt-2">{projectsStats.west.total}</p>
                </div>
                <div className="text-3xl sm:text-5xl opacity-20">🏛️</div>
              </div>
            </div>
          )}
          
          {/* بطاقة المشروع الشمالي */}
          {(user.role === 'admin' || 
            (user.projects && user.projects.includes('مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط'))) && (
            <div className="bg-gradient-to-br from-yellow-500 to-yellow-600 rounded-lg shadow-lg p-4 sm:p-6 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs sm:text-sm opacity-90">إجمالي بلاغات المشروع الشمالي</p>
                  <p className="text-2xl sm:text-3xl font-bold mt-1 sm:mt-2">{projectsStats.north.total}</p>
                </div>
                <div className="text-3xl sm:text-5xl opacity-20">🏛️</div>
              </div>
            </div>
          )}
          
          {/* بطاقة المشروع الجنوبي */}
          {(user.role === 'admin' || 
            (user.projects && user.projects.includes('مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط'))) && (
            <div className="bg-gradient-to-br from-purple-500 to-purple-600 rounded-lg shadow-lg p-4 sm:p-6 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs sm:text-sm opacity-90">إجمالي بلاغات المشروع الجنوبي</p>
                  <p className="text-2xl sm:text-3xl font-bold mt-1 sm:mt-2">{projectsStats.south.total}</p>
                </div>
                <div className="text-3xl sm:text-5xl opacity-20">🏛️</div>
              </div>
            </div>
          )}
        </div>

        {/* Charts - الرسوم البيانية */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Bar Chart */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-4">مقارنة البلاغات حسب المشاريع</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" style={{ fontSize: '12px' }} />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="total" fill="#3B82F6" name="إجمالي" />
                <Bar dataKey="fixed" fill="#10B981" name="مصلحة" />
                <Bar dataKey="asphaltRemaining" fill="#F59E0B" name="متبقي أسفلت" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Pie Chart */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-4">توزيع البلاغات حسب المشاريع</h3>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* AI Analysis - التحليل الذكي */}
        <div className="bg-gradient-to-r from-indigo-500 to-purple-600 rounded-lg shadow-lg p-6 text-white">
          <h3 className="text-2xl font-bold mb-4 flex items-center gap-2">
            🤖 التحليل الذكي بالذكاء الاصطناعي
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white/10 backdrop-blur-sm rounded-lg p-4">
              <h4 className="font-semibold mb-2">📈 تحليل الأداء:</h4>
              <p className="text-sm">
                {completionRate >= 80 ? '✅ أداء ممتاز! معدل الإنجاز مرتفع جداً.' : 
                 completionRate >= 60 ? '⚠️ أداء جيد، يمكن تحسينه.' : 
                 '❌ يحتاج إلى تحسين كبير في معدل الإنجاز.'}
              </p>
            </div>
            
            <div className="bg-white/10 backdrop-blur-sm rounded-lg p-4">
              <h4 className="font-semibold mb-2">🎯 توصيات:</h4>
              <p className="text-sm">
                {totalAsphaltRemaining > totalFixed * 0.3 ? 
                  '• التركيز على إنهاء الأسفلت المتبقي' : 
                  '• الاستمرار في الأداء الجيد'}
              </p>
            </div>
            
            <div className="bg-white/10 backdrop-blur-sm rounded-lg p-4">
              <h4 className="font-semibold mb-2">📊 المشروع الأفضل:</h4>
              <p className="text-sm">
                {projectsStats.west.total >= projectsStats.north.total && projectsStats.west.total >= projectsStats.south.total ? 
                  '🏆 المشروع الغربي (الأكثر نشاطاً)' : 
                 projectsStats.north.total >= projectsStats.west.total && projectsStats.north.total >= projectsStats.south.total ?
                  '🏆 المشروع الشمالي (الأكثر نشاطاً)' :
                  '🏆 المشروع الجنوبي (الأكثر نشاطاً)'}
              </p>
            </div>
            
            <div className="bg-white/10 backdrop-blur-sm rounded-lg p-4">
              <h4 className="font-semibold mb-2">⚡ حالة الرخص:</h4>
              <p className="text-sm">
                {licenseRate >= 80 ? '✅ نسبة الرخص ممتازة' : 
                 licenseRate >= 50 ? '⚠️ يجب متابعة إصدار الرخص' :
                 '❌ تأخر كبير في إصدار الرخص'}
              </p>
            </div>
          </div>
        </div>

        {/* 24 Hour Counter per Governorate */}
        {/* يظهر للـ: Admin، المستوى الأول، المستوى الثالث (محمود هارون) الذين لديهم صلاحيات جميع المحافظات */}
        {(
          user.role === 'admin' || 
          user.level === '1' || 
          user.level === 1 ||
          (user.governorates && user.governorates.length >= 6) ||
          user.name === 'Eng Mahmoud Haroun' ||
          user.name === 'محمود هارون'
        ) && Object.keys(last48HoursCounts).length > 0 && (
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <span className="text-red-600">🔴</span>
                البلاغات المضافة خلال 48 ساعة لكل محافظة
              </h3>
              <div className="text-sm text-gray-600 bg-gray-100 px-3 py-1 rounded-lg">
                📅 {new Date().toLocaleDateString('en-GB', { 
                  year: 'numeric', 
                  month: 'long', 
                  day: 'numeric',
                  weekday: 'long'
                })}
              </div>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
              <p className="text-sm text-blue-800">
                ⏰ يعرض البلاغات المضافة من تاريخ <strong>{new Date(Date.now() - 48*60*60*1000).toLocaleString('en-GB', { 
                  year: 'numeric', 
                  month: 'numeric', 
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })}</strong> حتى الآن
              </p>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
              {Object.entries(last48HoursCounts).length === 0 ? (
                <div className="col-span-full text-center py-8 text-gray-500">
                  لا توجد بلاغات جديدة خلال آخر 48 ساعة
                </div>
              ) : (
                Object.entries(last48HoursCounts)
                  .filter(([gov, count]) => count > 0)
                  .sort((a, b) => b[1] - a[1])
                  .map(([gov, count]) => (
                    <div key={gov} className="bg-gradient-to-br from-red-50 to-pink-50 border-2 border-red-300 rounded-lg p-4 hover:shadow-lg transition-all transform hover:scale-105">
                      <div className="text-xs font-bold text-gray-600 mb-1">🏛️</div>
                      <div className="text-sm font-bold text-gray-800 mb-2">{gov}</div>
                      <div className="flex items-baseline gap-1">
                        <div className="text-3xl font-bold text-red-600">{count}</div>
                        <div className="text-xs text-gray-600">بلاغ</div>
                      </div>
                      <div className="text-xs text-red-600 mt-1 font-medium">جديد خلال 48 ساعة</div>
                    </div>
                  ))
              )}
            </div>
            <div className="mt-4 text-xs text-gray-500 text-center">
              آخر تحديث: {new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>
          </div>
        )}

        {/* Projects Statistics */}
        {/* Admin فقط يرى جميع المشاريع، Level 1/2/3 يروا مشروعهم المحدد فقط */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {(user.role === 'admin' || (user.projects && user.projects.includes(PROJECT_NAMES.west))) && (
            <ProjectCard 
              title="مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط"
              stats={projectsStats.west}
              projectKey="west"
            />
          )}
          {(user.role === 'admin' || (user.projects && user.projects.includes(PROJECT_NAMES.north))) && (
            <ProjectCard 
              title="مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط"
              stats={projectsStats.north}
              projectKey="north"
            />
          )}
          {(user.role === 'admin' || (user.projects && user.projects.includes(PROJECT_NAMES.south))) && (
            <ProjectCard 
              title="مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط"
              stats={projectsStats.south}
              projectKey="south"
            />
          )}
        </div>

        {/* قسم سلة المحذوفات */}
        <div className="mt-8 bg-white rounded-xl shadow-lg p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-gray-900 flex items-center">
              <svg className="w-8 h-8 text-red-600 ml-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              سلة المحذوفات
            </h2>
            <button
              onClick={fetchDeletedReports}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              تحديث
            </button>
          </div>

          {loadingTrash ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
              <p className="text-gray-600 mt-4">جاري التحميل...</p>
            </div>
          ) : deletedReports.length === 0 ? (
            <div className="text-center py-12">
              <svg className="w-16 h-16 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
              </svg>
              <p className="text-gray-600 text-lg">لا توجد بلاغات محذوفة</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">رقم البلاغ</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">المحافظة</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">المشروع</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">حُذف بواسطة</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">تاريخ الحذف</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {deletedReports.map((report) => (
                    <tr key={report.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-blue-600">
                        {report.report_number}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        {report.governorate}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        {report.project}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span className="flex items-center text-red-600 font-medium">
                          <svg className="w-4 h-4 ml-1" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                          </svg>
                          {report.deleted_by_name || 'غير معروف'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        {report.deleted_at ? new Date(report.deleted_at).toLocaleString('ar-SA', {
                          year: 'numeric',
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit'
                        }) : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleRestoreReport(report.id)}
                            className="bg-green-600 hover:bg-green-700 text-white px-3 py-1 rounded text-xs font-medium transition-colors"
                            title="استرداد البلاغ"
                          >
                            استرداد
                          </button>
                          <button
                            onClick={() => handlePermanentDelete(report.id)}
                            className="bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded text-xs font-medium transition-colors"
                            title="حذف نهائي"
                          >
                            حذف نهائي
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}

export default NewDashboard;
