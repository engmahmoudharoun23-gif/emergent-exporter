import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import Layout from '../components/Layout';
import { PROJECT_GOVERNORATES } from '../utils/projectGovernoratesMap';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// دالة لتحويل التاريخ إلى اسم اليوم بالعربي
const getDayName = (dateString) => {
  const date = new Date(dateString);
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  return days[date.getDay()];
};

function Reports({ user, onLogout }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({ 
    search: '', 
    license_number: '', 
    project: '', 
    governorate: '', 
    contractor: '',
    report_type: '', 
    status: '',
    license_status: '',  // فلتر جديد للرخص
    my_reports: false,   // فلتر بلاغاتي
    created_by: ''       // فلتر حسب المستخدم
  });
  const [myReportsCount, setMyReportsCount] = useState(0);  // عدد بلاغاتي
  const [level3Users, setLevel3Users] = useState([]);  // قائمة مستخدمي المستوى 3
  const [contractors, setContractors] = useState([]);
  const [loadingImages, setLoadingImages] = useState({});  // تتبع الصور قيد التحميل
  const [reportImages, setReportImages] = useState({});     // تخزين الصور المحملة
  const [selectedReports, setSelectedReports] = useState([]);  // البلاغات المحددة للتصدير
  const [isAllSelected, setIsAllSelected] = useState(false);   // علامة لتحديد جميع البلاغات
  const [showNotesModal, setShowNotesModal] = useState(false);  // عرض modal الملاحظات
  const [currentNotes, setCurrentNotes] = useState('');         // الملاحظة الحالية
  
  // حالة الترقيم
  const [currentPage, setCurrentPage] = useState(1);
  const [reportsPerPage, setReportsPerPage] = useState(20);
  const [totalReports, setTotalReports] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  
  // قراءة المشروع وحالة المراجعة والمحافظة من URL عند التحميل أو تغيير URL
  // تطبيق الفلاتر من URL (للإشعارات)
  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const projectFromUrl = searchParams.get('project');
    const reviewStatusFromUrl = searchParams.get('review_status');
    const licenseStatusFromUrl = searchParams.get('license_status');
    const governorateFromUrl = searchParams.get('governorate');
    
    // إذا كان هناك فلاتر من URL
    if (reviewStatusFromUrl || licenseStatusFromUrl || governorateFromUrl) {
      let newLicenseStatus = '';
      
      // أولاً: تحقق من license_status مباشرة
      if (licenseStatusFromUrl) {
        newLicenseStatus = licenseStatusFromUrl;
      }
      // ثانياً: تحقق من review_status (للتوافق القديم)
      else if (reviewStatusFromUrl) {
        const decodedStatus = decodeURIComponent(reviewStatusFromUrl);
        if (decodedStatus.includes('بانتظار') || decodedStatus.includes('المراجعة')) {
          newLicenseStatus = 'review_pending';
        }
      }
      
      // تحديث الفلاتر مباشرة
      setFilters(prev => ({
        ...prev,
        governorate: governorateFromUrl || prev.governorate,
        license_status: newLicenseStatus || prev.license_status,
        project: projectFromUrl || prev.project
      }));
      
      setCurrentPage(1);
      window.scrollTo(0, 0);
    }
  }, [location.search, location.key]);
  
  // حساب المحافظات المتاحة حسب صلاحيات المستخدم
  const getAvailableGovernorates = () => {
    // المستوى الثالث (لديه محافظات محددة) - يرى محافظاته فقط
    if (user.governorates && user.governorates.length > 0) {
      return user.governorates;
    }
    
    // المستوى الثاني أو Admin (ليس لديه محافظات محددة)
    // إذا كان هناك مشروع محدد في الفلتر
    if (filters.project && PROJECT_GOVERNORATES[filters.project]) {
      return PROJECT_GOVERNORATES[filters.project];
    }
    
    // إذا كان المستخدم له مشاريع محددة - جمع محافظات مشاريعه
    if (user.projects && user.projects.length > 0) {
      const govs = [];
      user.projects.forEach(project => {
        if (PROJECT_GOVERNORATES[project]) {
          govs.push(...PROJECT_GOVERNORATES[project]);
        }
      });
      return [...new Set(govs)]; // إزالة التكرار
    }
    
    // افتراضياً (Admin بدون مشاريع) - {t('reports.allGovernorates')}
    return [...new Set(Object.values(PROJECT_GOVERNORATES).flat())];
  };

  // حساب المحافظات المتاحة لقسم التصدير بناءً على المشروع المحدد
  const getExportGovernorates = () => {
    // المستوى الثالث (لديه محافظات محددة) - يرى محافظاته فقط
    if (user.governorates && user.governorates.length > 0) {
      // إذا تم اختيار مشروع، فلتر المحافظات حسب المشروع
      if (exportFilters.project && PROJECT_GOVERNORATES[exportFilters.project]) {
        const projectGovs = PROJECT_GOVERNORATES[exportFilters.project];
        return user.governorates.filter(gov => projectGovs.includes(gov));
      }
      return user.governorates;
    }
    
    // إذا تم اختيار مشروع محدد في فلاتر التصدير
    if (exportFilters.project && PROJECT_GOVERNORATES[exportFilters.project]) {
      return PROJECT_GOVERNORATES[exportFilters.project];
    }
    
    // إذا كان المستخدم له مشاريع محددة - جمع محافظات مشاريعه
    if (user.projects && user.projects.length > 0) {
      const govs = [];
      user.projects.forEach(project => {
        if (PROJECT_GOVERNORATES[project]) {
          govs.push(...PROJECT_GOVERNORATES[project]);
        }
      });
      return [...new Set(govs)]; // إزالة التكرار
    }
    
    // افتراضياً (Admin بدون مشاريع) - جميع المحافظات
    return [...new Set(Object.values(PROJECT_GOVERNORATES).flat())];
  };
  // حقول التصدير منفصلة
  const [exportFilters, setExportFilters] = useState({
    project: '',  // إضافة فلتر المشروع
    governorate: '',
    contractor: '',
    report_type: '',
    status: '',
    license_status: '',
    date_from: '',
    date_to: '',
    created_by: ''  // فلتر المستخدم
  });
  const [exportCount, setExportCount] = useState(null);
  const [showImagesModal, setShowImagesModal] = useState(false);
  const [selectedImages, setSelectedImages] = useState([]);
  const [last24HoursCounts, setLast24HoursCounts] = useState({});

  useEffect(() => {
    fetchReports();
    // fetchLast24HoursCounts(); // تم تعطيله لتحسين الأداء
    fetchContractors();
  }, [currentPage, reportsPerPage, filters.project, filters.license_status, filters.governorate]);
  
  // جلب قائمة المستخدمين والعدد مرة واحدة عند التحميل
  useEffect(() => {
    const fetchLevel3Users = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await axios.get(`${API}/users/level3`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const users = response.data.users || [];
        console.log('Level 3 Users fetched:', users.length);
        setLevel3Users(users);
      } catch (error) {
        console.error('Error fetching level3 users:', error);
      }
    };
    
    const fetchMyReportsCount = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await axios.get(`${API}/reports/my-count`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setMyReportsCount(response.data.count || 0);
      } catch (error) {
        console.error('Error fetching my reports count:', error);
      }
    };
    
    fetchLevel3Users();
    fetchMyReportsCount();
  }, []);
  
  const fetchContractors = async () => {
    try {
      const response = await axios.get(`${API}/contractors`);
      setContractors(response.data);
    } catch (error) {
      console.error('Failed to fetch contractors:', error);
    }
  };

  const fetchLast24HoursCounts = async () => {
    // تم تعطيل هذا الطلب لتحسين الأداء
    // try {
    //   const response = await axios.get(`${API}/reports/last-24-hours`);
    //   setLast24HoursCounts(response.data);
    // } catch (error) {
    //   console.error('Error fetching 24 hours counts:', error);
    // }
  };

  const fetchReports = async () => {
    setLoading(true);
    
    // إعادة تعيين التحديد عند جلب بلاغات جديدة
    setSelectedReports([]);
    setIsAllSelected(false);
    
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => { if (value) params.append(key, value); });
      
      // إضافة معاملات الترقيم
      params.append('page', currentPage);
      params.append('limit', reportsPerPage);
      
      const response = await axios.get(`${API}/reports?${params}`);
      
      // تحديث البيانات من الاستجابة
      setReports(response.data.reports || []);
      setTotalReports(response.data.total_count || 0);
      setTotalPages(response.data.total_pages || 0);
    } catch (error) {
      console.error('Failed to fetch reports:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    setCurrentPage(1); // إعادة تعيين إلى الصفحة الأولى عند البحث
    fetchReports();
  };

  // دالة للبحث الفوري عند الكتابة
  const handleQuickSearch = (field, value) => {
    // تحديث الفلتر أولاً
    const newFilters = {...filters, [field]: value};
    setFilters(newFilters);
    setCurrentPage(1); // إعادة تعيين إلى الصفحة الأولى
    
    // بناء الـ query parameters
    const params = new URLSearchParams();
    Object.entries(newFilters).forEach(([key, val]) => { 
      if (val && val.trim()) params.append(key, val); 
    });
    
    // إضافة معاملات الترقيم
    params.append('page', 1);
    params.append('limit', reportsPerPage);
    
    // جلب البلاغات فوراً
    axios.get(`${API}/reports?${params}`)
      .then(response => {
        setReports(response.data.reports || []);
        setTotalReports(response.data.total_count || 0);
        setTotalPages(response.data.total_pages || 0);
      })
      .catch(error => console.error('Search error:', error));
  };

  const handleDelete = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا البلاغ؟')) return;
    try {
      await axios.delete(`${API}/reports/${id}`);
      toast.success('✅ تم حذف البلاغ بنجاح!');
      fetchReports();
    } catch (error) {
      console.error('Failed to delete report:', error);
      toast.error('حدث خطأ في حذف البلاغ');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedReports.length === 0) {
      toast.warning('الرجاء تحديد بلاغات للحذف');
      return;
    }
    
    if (!window.confirm(`هل أنت متأكد من حذف ${selectedReports.length} بلاغ؟`)) return;
    
    try {
      await axios.post(`${API}/reports/bulk-delete`, { ids: selectedReports });
      toast.success(`تم حذف ${selectedReports.length} بلاغ بنجاح`);
      setSelectedReports([]);
      fetchReports();
    } catch (error) {
      console.error('Failed to delete reports:', error);
      toast.error('حدث خطأ في حذف البلاغات');
    }
  };

  const toggleSelectReport = (id) => {
    setSelectedReports(prev => 
      prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]
    );
  };

  // تحديد جميع البلاغات في الصفحة الحالية
  const toggleSelectAll = () => {
    if (selectedReports.length === reports.length) {
      setSelectedReports([]);
    } else {
      setSelectedReports(reports.map(r => r.id));
    }
  };

  // تحديد جميع البلاغات - طريقة مبسطة وسريعة
  const selectAllReports = async () => {
    if (!window.confirm(`هل تريد تحديد جميع البلاغات (${totalReports} بلاغ)؟`)) {
      return;
    }

    // نستخدم علامة بسيطة بدلاً من جلب جميع IDs
    // هذا أسرع بكثير وأكثر موثوقية
    setIsAllSelected(true);
    setSelectedReports(reports.map(r => r.id)); // نحدد فقط البلاغات المعروضة للعرض
    toast.success(`✅ تم تحديد جميع البلاغات (${totalReports} بلاغ)!\n\nعند التصدير، سيتم تصدير جميع البلاغات حسب الفلاتر الحالية.`, {
      autoClose: 3000
    });
  };

  const handleFilterChange = (field, value) => {
    const newFilters = {...filters, [field]: value};
    setFilters(newFilters);
    setCurrentPage(1);
  };
  
  // تحديد/إلغاء تحديد بلاغ
  const toggleReportSelection = (reportId) => {
    if (selectedReports.includes(reportId)) {
      setSelectedReports(selectedReports.filter(id => id !== reportId));
    } else {
      setSelectedReports([...selectedReports, reportId]);
    }
  };
  
  // تبديل حالة المراجعة
  const handleReviewToggle = async (reportId, currentStatus) => {
    try {
      const token = localStorage.getItem('token');
      
      console.log('User attempting review:', user?.username);
      console.log('Current user object:', user);
      
      const response = await axios.put(
        `${API}/reports/${reportId}/review`,
        {},
        {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );
      
      // تحديث البلاغات في الـ state
      setReports(reports.map(report => 
        report.id === reportId 
          ? { ...report, review_status: response.data.review_status }
          : report
      ));
      
      toast.success(response.data.message);
    } catch (error) {
      console.error('Failed to update review status:', error);
      if (error.response?.data?.detail) {
        toast.error(error.response.data.detail);
      } else {
        toast.error('حدث خطأ في تحديث حالة المراجعة');
      }
    }
  };
  
  // دالة للتحقق من البلاغ الجديد (لم تتم مراجعته بعد)
  const isNewReport = (reviewStatus) => {
    return reviewStatus === 'بانتظار المراجعة';
  };
  
  // البحث السريع عن البلاغات حسب جميع الفلاتر
  const handleSearchExportCount = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      
      // إضافة جميع فلاتر التصدير
      if (exportFilters.project) params.append('project', exportFilters.project);
      if (exportFilters.governorate) params.append('governorate', exportFilters.governorate);
      if (exportFilters.contractor) params.append('contractor', exportFilters.contractor);
      if (exportFilters.report_type) params.append('report_type', exportFilters.report_type);
      if (exportFilters.license_status) params.append('license_status', exportFilters.license_status);
      if (exportFilters.date_from) params.append('date_from', exportFilters.date_from);
      if (exportFilters.date_to) params.append('date_to', exportFilters.date_to);
      if (exportFilters.created_by) params.append('created_by', exportFilters.created_by);
      
      // إضافة معاملات الترقيم
      params.append('page', 1);
      params.append('limit', reportsPerPage);
      
      const response = await axios.get(`${API}/reports?${params}`);
      
      // تحديث عدد البلاغات
      setExportCount(response.data.total_count || 0);
      
      // عرض البلاغات في الجدول فوراً
      setReports(response.data.reports || []);
      setTotalReports(response.data.total_count || 0);
      setTotalPages(response.data.total_pages || 0);
      setCurrentPage(1);
      
      setLoading(false);
    } catch (error) {
      console.error('Failed to get export count:', error);
      toast.error('حدث خطأ في البحث');
      setLoading(false);
    }
  };

  const handleExport = async (format) => {
    try {
      const params = new URLSearchParams();
      
      // إضافة جميع فلاتر التصدير
      if (exportFilters.project) params.append('project', exportFilters.project);
      if (exportFilters.governorate) params.append('governorate', exportFilters.governorate);
      if (exportFilters.contractor) params.append('contractor', exportFilters.contractor);
      if (exportFilters.report_type) params.append('report_type', exportFilters.report_type);
      if (exportFilters.license_status) params.append('license_status', exportFilters.license_status);
      if (exportFilters.date_from) params.append('date_from', exportFilters.date_from);
      if (exportFilters.date_to) params.append('date_to', exportFilters.date_to);
      if (exportFilters.created_by) params.append('created_by', exportFilters.created_by);
      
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
      toast.error('حدث خطأ في التصدير');
    }
  };
  
  // تصدير البلاغات المحددة - منطق مبسط وموثوق
  const handleExportSelected = async (format) => {
    if (selectedReports.length === 0) {
      toast.warning('الرجاء تحديد بلاغ واحد على الأقل');
      return;
    }
    
    const exportCount = isAllSelected ? totalReports : selectedReports.length;
    
    if (!window.confirm(`هل تريد تصدير ${exportCount} بلاغ؟`)) {
      return;
    }
    
    setLoading(true);
    try {
      // إذا تم تحديد "الكل"، استخدم التصدير بالفلاتر (أسرع وأكثر موثوقية)
      if (isAllSelected) {
        console.log('🚀 Exporting all reports using filters...');
        const params = new URLSearchParams();
        
        // إضافة جميع الفلاتر الحالية
        Object.entries(filters).forEach(([key, value]) => { 
          if (value) params.append(key, value); 
        });
        
        const response = await axios.get(
          `${API}/reports/export/${format}?${params}`, 
          { 
            responseType: 'blob',
            timeout: 300000 // 5 دقائق
          }
        );
        
        const url = window.URL.createObjectURL(new Blob([response.data]));
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `all_reports_${totalReports}.${format === 'excel' ? 'xlsx' : 'pdf'}`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        
        toast.success(`✅ تم تصدير ${totalReports} بلاغ بنجاح!`);
        
        // إعادة تعيين
        setSelectedReports([]);
        setIsAllSelected(false);
      } 
      // إذا كان العدد المحدد > 50، استخدم أيضاً التصدير بالفلاتر
      else if (selectedReports.length > 50) {
        console.log('🚀 Exporting large selection using filters...');
        const params = new URLSearchParams();
        
        // إضافة الفلاتر الحالية
        Object.entries(filters).forEach(([key, value]) => { 
          if (value) params.append(key, value); 
        });
        
        const response = await axios.get(
          `${API}/reports/export/${format}?${params}`, 
          { 
            responseType: 'blob',
            timeout: 300000
          }
        );
        
        const url = window.URL.createObjectURL(new Blob([response.data]));
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `reports_${selectedReports.length}.${format === 'excel' ? 'xlsx' : 'pdf'}`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        
        toast.success(`✅ تم تصدير ${selectedReports.length} بلاغ بنجاح!`);
        setSelectedReports([]);
      }
      // للأعداد الصغيرة فقط، استخدم export-selected
      else {
        console.log('📦 Exporting small selection using IDs...');
        const payload = { 
          report_ids: selectedReports
        };
        
        if (filters.project) {
          payload.project = filters.project;
        }
        
        const response = await axios.post(
          `${API}/reports/export-selected/${format}`,
          payload,
          { 
            responseType: 'blob',
            timeout: 120000
          }
        );
        
        const url = window.URL.createObjectURL(new Blob([response.data]));
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `selected_reports_${selectedReports.length}.${format === 'excel' ? 'xlsx' : 'pdf'}`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        
        toast.success(`✅ تم تصدير ${selectedReports.length} بلاغ بنجاح!`);
        setSelectedReports([]);
      }
    } catch (error) {
      console.error('❌ Export failed:', error);
      const errorMsg = error.response?.data?.detail || error.message || 'حدث خطأ غير متوقع';
      toast.error(`حدث خطأ في تصدير البلاغات: ${errorMsg}\n\nالرجاء المحاولة مرة أخرى.`);
    } finally {
      setLoading(false);
    }
  };

  // جلب الصور لبلاغ معين
  const fetchReportImages = async (reportId) => {
    setLoadingImages(prev => ({ ...prev, [reportId]: true }));
    
    try {
      const response = await axios.get(`${API}/reports/${reportId}/images`);
      const images = response.data.images || [];
      
      // حفظ الصور في state
      setReportImages(prev => ({ ...prev, [reportId]: images }));
      
      // عرض الصور في Modal
      if (images.length > 0) {
        setSelectedImages(images);
        setShowImagesModal(true);
      } else {
        toast.info('لا توجد صور لهذا البلاغ');
      }
    } catch (error) {
      console.error('Failed to fetch images:', error);
      toast.error('حدث خطأ في تحميل الصور');
    } finally {
      setLoadingImages(prev => ({ ...prev, [reportId]: false }));
    }
  };

  const viewImages = (images) => {
    setSelectedImages(images);
    setShowImagesModal(true);
  };

  const downloadImage = async (imageData, index) => {
    try {
      // تحويل base64 إلى blob
      const response = await fetch(imageData);
      const blob = await response.blob();
      
      // إنشاء URL للتحميل
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `image_${index + 1}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      // تنظيف URL بعد التحميل
      setTimeout(() => window.URL.revokeObjectURL(url), 100);
    } catch (error) {
      console.error('Error downloading image:', error);
      toast.error(`❌ فشل تحميل الصورة ${index + 1}`);
    }
  };

  // دالة للتبديل بين جميع البلاغات وبلاغاتي
  const toggleMyReports = () => {
    const newMyReports = !filters.my_reports;
    setFilters({...filters, my_reports: newMyReports});
    setCurrentPage(1);
  };

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="space-y-6">
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <h2 className="text-3xl font-bold text-gray-900">البلاغات</h2>
            <span className="text-sm text-gray-600">
              ({totalReports} بلاغ)
            </span>
            
            {/* أيقونة بلاغاتي - تظهر لمستخدمين محددين */}
            {(user.username === 'Mohamed Esmat' || 
              user.username === 'ElShazly' || 
              user.username === 'Eng Mahmoud Haroun' ||
              user.role === 'admin' ||
              user.can_create_subusers === true ||
              (user.governorates && user.governorates.length === 0)) && (
              <button
                onClick={toggleMyReports}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-all ${
                  filters.my_reports 
                    ? 'bg-green-600 text-white shadow-lg' 
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
                title="عرض البلاغات التي قمت بإدخالها"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"/>
                </svg>
                <span>بلاغاتي</span>
                {myReportsCount > 0 && (
                  <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                    filters.my_reports ? 'bg-white text-green-600' : 'bg-green-600 text-white'
                  }`}>
                    {myReportsCount}
                  </span>
                )}
              </button>
            )}
          </div>
          <Link to="/reports/new" className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-medium transition-colors">+ إضافة بلاغ جديد</Link>
        </div>
        
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4">
            <svg className="inline-block w-5 h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            البحث والفلترة
          </h3>
          
          {/* للمستخدمين: بحث مبسط مع الفلاتر */}
          {user.role !== 'admin' && user.projects && user.projects.length > 0 ? (
            <>
              <div className="mb-4">
                <input 
                  type="text" 
                  placeholder="🔍 ابحث برقم البلاغ أو رقم الرخصة (فوري)" 
                  value={filters.search} 
                  onChange={(e) => handleQuickSearch('search', e.target.value)}
                  onPaste={(e) => {
                    // السماح بالنسخ واللصق والبحث الفوري
                    setTimeout(() => {
                      handleQuickSearch('search', e.target.value);
                    }, 10);
                  }}
                  className="w-full px-4 py-3 border-2 border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-lg font-medium" 
                  autoComplete="off"
                  spellCheck="false"
                />
              </div>
              
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">المحافظة</label>
                  <select 
                    value={filters.governorate} 
                    onChange={(e) => setFilters({...filters, governorate: e.target.value})} 
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">{t('reports.allGovernorates')}</option>
                    {getAvailableGovernorates().map(gov => (
                      <option key={gov} value={gov}>
                        {gov}
                        {last24HoursCounts[gov] > 0 && ` (🔴 ${last24HoursCounts[gov]})`}
                      </option>
                    ))}
                  </select>
                  {/* عرض عداد 24 ساعة للمحافظة المختارة */}
                  {filters.governorate && last24HoursCounts[filters.governorate] > 0 && (
                    <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded-lg">
                      <p className="text-xs text-red-700 font-bold flex items-center gap-1">
                        🔴 {last24HoursCounts[filters.governorate]} بلاغ جديد خلال 24 ساعة
                      </p>
                    </div>
                  )}
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">المقاول</label>
                  <select 
                    value={filters.contractor} 
                    onChange={(e) => setFilters({...filters, contractor: e.target.value})} 
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">{t('reports.allContractors')}</option>
                    {contractors.map(contractor => (
                      <option key={contractor.id} value={contractor.name}>
                        {contractor.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">نوع البلاغ</label>
                  <select value={filters.report_type} onChange={(e) => setFilters({...filters, report_type: e.target.value})} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="">{t('reports.allTypes')}</option>
                    <option value="ترابي">ترابي</option>
                    <option value="بلاط">بلاط</option>
                    <option value="أسفلت">أسفلت</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">الحالة / الرخصة</label>
                  <select 
                    value={filters.license_status} 
                    onChange={(e) => handleFilterChange('license_status', e.target.value)} 
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                  >
                    <option value="">🔍 {t('reports.allStatuses')}</option>
                    <optgroup label="حسب الحالة">
                      <option value="status_fixed">✅ تم الإصلاح</option>
                      <option value="status_asphalt">🛣️ تم الإصلاح - ومتبقي الأسفلت</option>
                    </optgroup>
                    <optgroup label="حسب الرخصة">
                      <option value="license_issued">📋 تم إصدار رخص</option>
                      <option value="license_not_issued">❌ لم يتم إصدار رخصة</option>
                    </optgroup>
                  </select>
                </div>
              </div>
              
              {/* أزرار البحث وإعادة التعيين */}
              <div className="flex justify-end gap-3 mt-4">
                <button 
                  onClick={fetchReports}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-medium transition-colors flex items-center justify-center"
                >
                  <svg className="w-5 h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  {t('common.search')}
                </button>
                
                <button 
                  onClick={() => {
                    setFilters({ search: '', license_number: '', project: '', governorate: '', contractor: '', report_type: '', status: '' });
                    setCurrentPage(1);
                    fetchReports();
                  }}
                  className="bg-gray-600 hover:bg-gray-700 text-white px-6 py-2 rounded-lg font-medium transition-colors flex items-center justify-center"
                >
                  <svg className="w-5 h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  {t('common.reset')}
                </button>
              </div>
            
            </>
          ) : (
            /* للمسؤول: بحث كامل كما كان */
            <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <input 
                type="text" 
                placeholder="🔍 ابحث برقم البلاغ أو رقم الرخصة (فوري)" 
                value={filters.search} 
                onChange={(e) => handleQuickSearch('search', e.target.value)}
                className="px-4 py-3 border-2 border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-lg font-medium" 
              />
              
              <select 
                value={filters.project} 
                onChange={(e) => setFilters({...filters, project: e.target.value, governorate: ''})} 
                className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">جميع المشاريع</option>
                <option value="مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط">المشروع الغربي</option>
                <option value="مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط">المشروع الشمالي</option>
                <option value="مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط">المشروع الجنوبي</option>
              </select>
              
              <select 
                value={filters.governorate} 
                onChange={(e) => setFilters({...filters, governorate: e.target.value})} 
                className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={!filters.project}
              >
                <option value="">{t('reports.allGovernorates')}</option>
                {filters.project && PROJECT_GOVERNORATES[filters.project]?.map(gov => (
                  <option key={gov} value={gov}>{gov}</option>
              ))}
            </select>
              
              {/* الفلاتر الإضافية للمسؤول */}
              <select 
                value={filters.contractor} 
                onChange={(e) => setFilters({...filters, contractor: e.target.value})} 
                className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">{t('reports.allContractors')}</option>
                {contractors.map(contractor => (
                  <option key={contractor.id} value={contractor.name}>
                    {contractor.name}
                  </option>
                ))}
              </select>
              
              <select value={filters.report_type} onChange={(e) => setFilters({...filters, report_type: e.target.value})} className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">{t('reports.allTypes')}</option>
                <option value="ترابي">ترابي</option>
                <option value="بلاط">بلاط</option>
                <option value="أسفلت">أسفلت</option>
              </select>
              
              <select 
                value={filters.license_status} 
                onChange={(e) => handleFilterChange('license_status', e.target.value)} 
                className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
              >
                <option value="">🔍 {t('reports.allStatuses')}</option>
                <optgroup label="حسب الحالة">
                  <option value="status_fixed">✅ تم الإصلاح</option>
                  <option value="status_asphalt">🛣️ تم الإصلاح - ومتبقي الأسفلت</option>
                </optgroup>
                <optgroup label="حسب الرخصة">
                  <option value="license_issued">📋 تم إصدار رخص</option>
                  <option value="license_not_issued">❌ لم يتم إصدار رخصة</option>
                </optgroup>
              </select>
            </div>
            
            {/* أزرار البحث وإعادة التعيين */}
            <div className="flex justify-end gap-3 mt-4">
              <button 
                onClick={fetchReports}
                className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-medium transition-colors flex items-center justify-center"
              >
                <svg className="w-5 h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                بحث
              </button>
              
              <button 
                onClick={() => {
                  setFilters({ search: '', license_number: '', project: '', governorate: '', contractor: '', report_type: '', status: '', license_status: '' });
                  setCurrentPage(1);
                  fetchReports();
                }}
                className="bg-gray-600 hover:bg-gray-700 text-white px-6 py-2 rounded-lg font-medium transition-colors flex items-center justify-center"
              >
                <svg className="w-5 h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                إعادة تعيين
              </button>
            </div>
            </>
          )}
          
          <div className="hidden grid-cols-1 md:grid-cols-3 gap-4">
            <select value={filters.governorate} onChange={(e) => setFilters({...filters, governorate: e.target.value})} className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">اختر المحافظة</option>
              <option value="الدوادمي">الدوادمي</option>
              <option value="عفيف">عفيف</option>
              <option value="شقراء">شقراء</option>
              <option value="مرات">مرات</option>
              <option value="القصب">القصب</option>
              <option value="المزاحمية">المزاحمية</option>
              <option value="ضرماء">ضرماء</option>
              <option value="القويعية">القويعية</option>
              <option value="الرين">الرين</option>
            </select>
            
            <select value={filters.report_type} onChange={(e) => setFilters({...filters, report_type: e.target.value})} className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">نوع البلاغ</option>
              <option value="ترابي">ترابي</option>
              <option value="بلاط">بلاط</option>
              <option value="أسفلت">أسفلت</option>
            </select>
            
            <select value={filters.status} onChange={(e) => setFilters({...filters, status: e.target.value})} className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">الحالة</option>
              <option value="تم الإصلاح">تم الإصلاح</option>
              <option value="تم الإصلاح-ومتبقي الأسفلت">تم الإصلاح-ومتبقي الأسفلت</option>
            </select>
            
            <select 
              value={filters.license_status} 
              onChange={(e) => handleFilterChange('license_status', e.target.value)} 
              className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
            >
              <option value="">🔍 {t('reports.allStatuses')}</option>
              <optgroup label="حسب الحالة">
                <option value="status_fixed">✅ تم الإصلاح</option>
                <option value="status_asphalt">🛣️ تم الإصلاح - ومتبقي الأسفلت</option>
              </optgroup>
              <optgroup label="حسب الرخصة">
                <option value="license_issued">📋 تم إصدار رخص</option>
                <option value="license_not_issued">❌ لم يتم إصدار رخصة</option>
              </optgroup>
            </select>
          </div>
          
          {/* قسم التصدير مع فلاتر المحافظة والتاريخ */}
          <div className="mt-4 bg-gradient-to-r from-gray-50 to-gray-100 p-5 rounded-lg border-2 border-gray-300 shadow-sm">
            <h3 className="text-sm font-bold text-gray-700 mb-3 flex items-center">
              <svg className="w-5 h-5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              تصدير البلاغات (Excel / PDF)
            </h3>
            
            <div className="flex items-center gap-3 flex-wrap">
              {/* اختيار المشروع */}
              {(user?.role === 'admin' || (user?.projects && user.projects.length > 1)) && (
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-gray-700">📁 المشروع:</label>
                  <select 
                    value={exportFilters.project} 
                    onChange={(e) => {
                      setExportFilters({...exportFilters, project: e.target.value, governorate: ''});
                      setExportCount(null);
                    }}
                    className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm min-w-[200px]"
                  >
                    <option value="">جميع المشاريع</option>
                    {user?.role === 'admin' ? (
                      <>
                        <option value="مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط">المشروع الغربي</option>
                        <option value="مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط">المشروع الشمالي</option>
                        <option value="مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط">المشروع الجنوبي</option>
                      </>
                    ) : (
                      user?.projects?.map((project) => (
                        <option key={project} value={project}>{project}</option>
                      ))
                    )}
                  </select>
                </div>
              )}
              
              {/* اختيار المحافظة حسب الصلاحيات */}
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-gray-700">🏛️ المحافظة:</label>
                <select 
                  value={exportFilters.governorate} 
                  onChange={(e) => {
                    setExportFilters({...exportFilters, governorate: e.target.value});
                    setExportCount(null); // إعادة تعيين العدد عند تغيير الفلتر
                  }}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm min-w-[150px]"
                >
                  <option value="">
                    {exportFilters.project ? 'جميع محافظات المشروع' : (user?.governorates && user.governorates.length > 0 ? `${t('reports.allGovernorates')} المسموح بها` : t('reports.allGovernorates'))}
                  </option>
                  {/* استخدام getExportGovernorates() للحصول على المحافظات المناسبة حسب المشروع المختار */}
                  {getExportGovernorates().map((gov) => (
                    <option key={gov} value={gov}>{gov}</option>
                  ))}
                </select>
              </div>
              
              {/* المقاول */}
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-gray-700">👷 المقاول:</label>
                <select 
                  value={exportFilters.contractor || ''} 
                  onChange={(e) => {
                    setExportFilters({...exportFilters, contractor: e.target.value});
                    setExportCount(null);
                  }}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm min-w-[150px]"
                >
                  <option value="">{t('reports.allContractors')}</option>
                  {contractors.map(contractor => (
                    <option key={contractor.id} value={contractor.name}>
                      {contractor.name}
                    </option>
                  ))}
                </select>
              </div>
              
              {/* نوع البلاغ */}
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-gray-700">📋 نوع البلاغ:</label>
                <select 
                  value={exportFilters.report_type || ''} 
                  onChange={(e) => {
                    setExportFilters({...exportFilters, report_type: e.target.value});
                    setExportCount(null);
                  }}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm min-w-[120px]"
                >
                  <option value="">{t('reports.allTypes')}</option>
                  <option value="ترابي">ترابي</option>
                  <option value="بلاط">بلاط</option>
                  <option value="أسفلت">أسفلت</option>
                </select>
              </div>
              
              {/* الحالة / الرخصة */}
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-gray-700">✅ الحالة:</label>
                <select 
                  value={exportFilters.license_status || ''} 
                  onChange={(e) => {
                    setExportFilters({...exportFilters, license_status: e.target.value});
                    setExportCount(null);
                  }}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm min-w-[200px] font-medium"
                >
                  <option value="">🔍 {t('reports.allStatuses')}</option>
                  <optgroup label="حسب الحالة">
                    <option value="status_fixed">✅ تم الإصلاح</option>
                    <option value="status_asphalt">🛣️ تم الإصلاح - ومتبقي الأسفلت</option>
                  </optgroup>
                  <optgroup label="حسب المراجعة">
                    <option value="review_pending">⏳ بإنتظار المراجعة</option>
                  </optgroup>
                  <optgroup label="حسب الرخصة">
                    <option value="license_issued">📋 تم إصدار رخص</option>
                    <option value="license_not_issued">❌ لم يتم إصدار رخصة</option>
                  </optgroup>
                </select>
              </div>
              
              {/* فلتر المستخدم - للمشروع الغربي فقط ولحسابات محددة */}
              {level3Users && level3Users.length > 0 && 
               (user?.role === 'admin' || user?.username === 'Eng Mahmoud Haroun' || user?.username === 'Eng Medhat Hussien' || user?.username === 'beit_khebra') &&
               (exportFilters.project === 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط' || 
                (user?.projects?.length === 1 && user?.projects[0] === 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط')) && (
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-gray-700">👤 المستخدم:</label>
                  <select 
                    value={exportFilters.created_by || ''} 
                    onChange={(e) => {
                      setExportFilters({...exportFilters, created_by: e.target.value});
                      setFilters({...filters, created_by: e.target.value});
                      setExportCount(null);
                    }}
                    className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm min-w-[180px]"
                  >
                    <option value="">{t('reports.allUsers')}</option>
                    {level3Users.map(user => (
                      <option key={user.id} value={user.id}>
                        {user.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              
              {/* حقول التاريخ */}
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-gray-700">📅 من تاريخ:</label>
                <input 
                  type="date" 
                  value={exportFilters.date_from} 
                  onChange={(e) => {
                    setExportFilters({...exportFilters, date_from: e.target.value});
                    setExportCount(null);
                  }}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
              </div>
              
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-gray-700">📅 إلى تاريخ:</label>
                <input 
                  type="date" 
                  value={exportFilters.date_to} 
                  onChange={(e) => {
                    setExportFilters({...exportFilters, date_to: e.target.value});
                    setExportCount(null);
                  }}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
              </div>
              
              {/* زر البحث */}
              <button 
                onClick={handleSearchExportCount}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center"
              >
                <svg className="inline-block w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                بحث وعرض
              </button>
              
              {/* زر إعادة تعيين */}
              <button 
                onClick={() => {
                  setExportFilters({ governorate: '', contractor: '', report_type: '', status: '', date_from: '', date_to: '' });
                  setExportCount(null);
                  fetchReports(); // إرجاع جميع البلاغات
                }}
                className="bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center"
              >
                <svg className="inline-block w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                إعادة تعيين
              </button>
              
              {/* عرض عدد البلاغات */}
              {exportCount !== null && (
                <div className="bg-white px-4 py-2 rounded-lg border-2 border-blue-500 text-sm font-bold text-blue-700 flex items-center">
                  <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  عدد البلاغات: {exportCount}
                </div>
              )}
              
              {/* أزرار التصدير */}
              <button 
                onClick={() => handleExport('excel')} 
                className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center"
                disabled={exportCount === 0}
              >
                <svg className="inline-block w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                تصدير Excel
              </button>
              <button 
                onClick={() => handleExport('pdf')} 
                className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center"
                disabled={exportCount === 0}
              >
                <svg className="inline-block w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
                تصدير PDF
              </button>
            </div>
          </div>
          
          {/* أزرار تصدير البلاغات المحددة */}
          {selectedReports.length > 0 && (
            <div className="mt-4 p-4 bg-blue-50 rounded-lg border-2 border-blue-300">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <span className="font-bold text-blue-900">تم تحديد {selectedReports.length} بلاغ</span>
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={() => handleExportSelected('excel')}
                    className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center"
                  >
                    <svg className="w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    تصدير المحدد Excel
                  </button>
                  <button 
                    onClick={() => handleExportSelected('pdf')}
                    className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center"
                  >
                    <svg className="w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                    </svg>
                    تصدير المحدد PDF
                  </button>
                  <button 
                    onClick={handleBulkDelete} 
                    className="bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center"
                  >
                <svg className="inline-block w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                حذف المحدد ({selectedReports.length})
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
        
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                    <div className="flex flex-col items-center gap-1">
                      <input 
                        type="checkbox" 
                        checked={selectedReports.length === reports.length && reports.length > 0}
                        onChange={toggleSelectAll}
                        className="w-4 h-4 text-blue-600 rounded"
                        title="تحديد البلاغات في الصفحة الحالية"
                      />
                      <div className="flex gap-1 mt-1">
                        <button
                          onClick={toggleSelectAll}
                          className="text-xs text-blue-600 hover:text-blue-800 underline"
                          title="تحديد/إلغاء تحديد البلاغات في هذه الصفحة"
                        >
                          الصفحة
                        </button>
                        <span className="text-gray-400">|</span>
                        <button
                          onClick={selectAllReports}
                          className="text-xs text-green-600 hover:text-green-800 underline font-bold"
                          title={`تحديد جميع البلاغات (${totalReports} بلاغ)`}
                        >
                          الكل ({totalReports})
                        </button>
                        <span className="text-gray-400">|</span>
                        <button
                          onClick={() => setSelectedReports([])}
                          className="text-xs text-red-600 hover:text-red-800 underline"
                          title="إلغاء جميع التحديدات"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('reports.tableHeaders.governorate')}</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('reports.tableHeaders.reportNumber')}</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('reports.tableHeaders.receiveDate')}</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('reports.tableHeaders.licenseNumber')}</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('reports.tableHeaders.contractor')}</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('reports.tableHeaders.closedDate')}</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('reports.tableHeaders.status')}</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('reports.tableHeaders.reportType')}</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('reports.tableHeaders.createdBy')}</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('reports.tableHeaders.reviewStatus')}</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('reports.tableHeaders.notes')}</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('reports.tableHeaders.images')}</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <tr><td colSpan="13" className="px-6 py-4 text-center text-gray-500">جاري التحميل...</td></tr>
                ) : reports.length === 0 ? (
                  <tr>
                    <td colSpan="13" className="px-6 py-8 text-center">
                      <div className="flex flex-col items-center justify-center space-y-3">
                        <svg className="w-16 h-16 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        <div className="text-lg font-semibold text-gray-600">
                          {filters.project ? (
                            <>
                              <p className="text-xl">📭 لا توجد بلاغات لهذا المشروع</p>
                              <p className="text-sm text-gray-500 mt-2">المشروع: {filters.project}</p>
                              <p className="text-xs text-gray-400 mt-1">هذا المشروع لا يحتوي على بلاغات حالياً</p>
                            </>
                          ) : (
                            <p>لا توجد بلاغات</p>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  reports.map(report => {
                    const isNew = isNewReport(report.review_status);
                    return (
                    <tr key={report.id} className={`${selectedReports.includes(report.id) ? 'bg-blue-50' : ''} ${isNew ? 'bg-green-50 border-l-4 border-green-500' : ''}`}>
                      <td className="px-6 py-4 whitespace-nowrap text-center">
                        <input 
                          type="checkbox" 
                          checked={selectedReports.includes(report.id)}
                          onChange={() => toggleSelectReport(report.id)}
                          className="w-4 h-4 text-blue-600 rounded"
                        />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        <div className="flex items-center gap-2">
                          {report.governorate}
                          {isNew && (
                            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-bold bg-green-500 text-white animate-pulse">
                              ⭐ {t('reports.newBadge')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{report.report_number}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <div className="flex flex-col">
                          <span className="text-blue-600 font-medium">
                            {new Date(report.created_at).toLocaleDateString('en-GB')}
                          </span>
                          <span className="text-xs text-gray-500 font-medium">
                            {getDayName(report.created_at)}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{report.license_number}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        <span className="font-medium text-blue-700">{report.contractor || 'غير محدد'}</span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        {report.closed_at ? (
                          <span className="text-green-600 font-medium">
                            {new Date(report.closed_at).toLocaleDateString('en-GB')}
                          </span>
                        ) : (
                          <span className="text-gray-400 text-xs">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span className="px-2 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-800">
                          {report.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{report.report_type}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        <span className="font-medium text-green-700">{report.created_by_name || 'غير معروف'}</span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <button
                          onClick={() => handleReviewToggle(report.id, report.review_status)}
                          className={`px-3 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                            report.review_status === 'تمت المراجعة'
                              ? 'bg-green-100 text-green-800 hover:bg-green-200'
                              : 'bg-yellow-100 text-yellow-800 hover:bg-yellow-200'
                          }`}
                          title="اضغط لتغيير حالة المراجعة"
                        >
                          {report.review_status || 'بانتظار المراجعة'}
                        </button>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        {report.notes ? (
                          <button
                            onClick={() => {
                              setCurrentNotes(report.notes);
                              setShowNotesModal(true);
                            }}
                            className="text-purple-600 hover:text-purple-900 flex items-center font-medium"
                            title="اضغط لعرض الملاحظة"
                          >
                            <svg className="w-5 h-5 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            عرض
                          </button>
                        ) : (
                          <span className="text-gray-400 text-xs">لا توجد</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        {reportImages[report.id] ? (
                          // إذا تم تحميل الصور مسبقاً، عرض زر لفتحها
                          <button 
                            onClick={() => viewImages(reportImages[report.id])}
                            className="text-green-600 hover:text-green-900 flex items-center font-medium"
                          >
                            <svg className="w-5 h-5 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                            ({reportImages[report.id].length})
                          </button>
                        ) : (
                          // زر لتحميل الصور
                          <button 
                            onClick={() => fetchReportImages(report.id)}
                            disabled={loadingImages[report.id]}
                            className="text-blue-600 hover:text-blue-900 flex items-center font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {loadingImages[report.id] ? (
                              <>
                                <svg className="animate-spin w-4 h-4 ml-1" fill="none" viewBox="0 0 24 24">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                جاري التحميل...
                              </>
                            ) : (
                              <>
                                <svg className="w-5 h-5 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                </svg>
                                عرض الصور
                              </>
                            )}
                          </button>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2 space-x-reverse">
                        <button onClick={() => navigate(`/reports/edit/${report.id}`)} className="text-blue-600 hover:text-blue-900">{t('reports.actions.edit')}</button>
                        <button onClick={() => handleDelete(report.id)} className="text-red-600 hover:text-red-900">{t('reports.actions.delete')}</button>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          
          {/* عناصر التحكم بالترقيم */}
          {totalReports > 0 && (
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 px-4">
              {/* اختيار عدد البلاغات في الصفحة */}
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-gray-700">عدد البلاغات في الصفحة:</label>
                <select
                  value={reportsPerPage}
                  onChange={(e) => {
                    setReportsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
              
              {/* معلومات الصفحة */}
              <div className="text-sm text-gray-600">
                عرض {((currentPage - 1) * reportsPerPage) + 1} - {Math.min(currentPage * reportsPerPage, totalReports)} من {totalReports}
              </div>
              
              {/* أزرار التنقل */}
              <div className="flex items-center gap-2">
                {/* زر الصفحة الأولى */}
                <button
                  onClick={() => setCurrentPage(1)}
                  disabled={currentPage === 1}
                  className={`px-3 py-2 rounded-lg font-medium transition-colors ${
                    currentPage === 1
                      ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  الأولى
                </button>
                
                {/* زر السابق */}
                <button
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                    currentPage === 1
                      ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  السابق
                </button>
                
                {/* أرقام الصفحات */}
                <div className="flex gap-1">
                  {[...Array(Math.min(5, totalPages))].map((_, idx) => {
                    let pageNum;
                    if (totalPages <= 5) {
                      pageNum = idx + 1;
                    } else if (currentPage <= 3) {
                      pageNum = idx + 1;
                    } else if (currentPage >= totalPages - 2) {
                      pageNum = totalPages - 4 + idx;
                    } else {
                      pageNum = currentPage - 2 + idx;
                    }
                    
                    return (
                      <button
                        key={pageNum}
                        onClick={() => setCurrentPage(pageNum)}
                        className={`px-3 py-2 rounded-lg font-medium transition-colors ${
                          currentPage === pageNum
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>
                
                {/* زر التالي */}
                <button
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage === totalPages}
                  className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                    currentPage === totalPages
                      ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  التالي
                </button>
                
                {/* زر الصفحة الأخيرة */}
                <button
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={currentPage === totalPages}
                  className={`px-3 py-2 rounded-lg font-medium transition-colors ${
                    currentPage === totalPages
                      ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  الأخيرة
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      
      {showImagesModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={() => setShowImagesModal(false)}>
          <div className="bg-white rounded-lg p-6 max-w-4xl max-h-[90vh] overflow-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-3">
                <h3 className="text-xl font-bold text-gray-900">صور البلاغ ({selectedImages.length})</h3>
                {/* زر تحميل الكل */}
                <button 
                  onClick={async () => {
                    toast.info(`📥 جارِ تحميل ${selectedImages.length} صورة...`);
                    for (let i = 0; i < selectedImages.length; i++) {
                      await downloadImage(selectedImages[i], i);
                      // انتظار صغير بين كل تحميل لتجنب حظر المتصفح
                      await new Promise(resolve => setTimeout(resolve, 300));
                    }
                    toast.success(`✅ تم تحميل ${selectedImages.length} صورة بنجاح`);
                  }}
                  className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  تحميل الكل
                </button>
              </div>
              <button onClick={() => setShowImagesModal(false)} className="text-gray-500 hover:text-gray-700">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {selectedImages.map((img, index) => (
                <div key={index} className="relative group">
                  <img src={img} alt={`صورة ${index + 1}`} className="w-full h-auto rounded-lg" />
                  <button
                    onClick={() => downloadImage(img, index)}
                    className="absolute bottom-2 right-2 bg-blue-600 text-white px-3 py-1 rounded-lg text-sm opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <svg className="inline-block w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    تحميل
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal الملاحظات */}
      {showNotesModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={() => setShowNotesModal(false)}>
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold text-gray-900">📝 الملاحظات</h3>
              <button
                onClick={() => setShowNotesModal(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="bg-gray-50 rounded-lg p-4 whitespace-pre-wrap text-gray-700">
              {currentNotes || 'لا توجد ملاحظات'}
            </div>
            <div className="mt-4 flex justify-end">
              <button
                onClick={() => setShowNotesModal(false)}
                className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-medium transition-colors"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

export default Reports;
