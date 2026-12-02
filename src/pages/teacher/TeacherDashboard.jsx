/**
 * Vidhyadhirsti — Teacher Dashboard
 * Full-featured teacher portal with sub-navigation.
 * Tabs: Overview | Upload & Analyse | Courses | Students | Lessons
 */

import { useState, useEffect, useCallback } from 'react';
import { Routes, Route, useNavigate, NavLink, Navigate } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';
import { TeacherOverview } from './TeacherOverview';
import { TeacherUpload } from './TeacherUpload';
import { TeacherResources } from './TeacherResources';
import { TeacherCourses } from './TeacherCourses';
import { TeacherStudents } from './TeacherStudents';
import { TeacherLessonPlanner } from './TeacherLessonPlanner';
import './TeacherDashboard.css';

export function TeacherDashboard() {
  const { user, logout } = useAuth();

  const navItems = [
    { to: '/teacher', label: '🏠 Overview', end: true },
    { to: '/teacher/plan', label: '📋 Plan a Lesson' },
    { to: '/teacher/upload', label: '📤 Upload & Analyse' },
    { to: '/teacher/resources', label: '📚 My Resources' },
    { to: '/teacher/courses', label: '🎓 Courses' },
    { to: '/teacher/students', label: '👨‍🎓 Students' },
  ];

  return (
    <div className="teacher-root">
      {/* Animated ambient backdrop matching student dashboard */}
      <div className="dash-bg">
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
      </div>

      {/* Sidebar */}
      <aside className="teacher-sidebar">
        <div className="teacher-brand">
          <img src="/vidyadrishti_logo.jpg" alt="VidyaDrishti" className="teacher-brand-logo" />
          <div>
            <div className="teacher-brand-name">Vidhyadhirsti</div>
            <div className="teacher-brand-sub">Teacher Portal</div>
          </div>
        </div>

        <nav className="teacher-nav">
          {navItems.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `teacher-nav-item ${isActive ? 'active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}

          <div style={{ margin: '16px 0 8px', borderTop: '1px solid rgba(15,23,42,0.08)' }} />
          <NavLink to="/" className="teacher-nav-item teacher-nav-student-link">
            🎒 Student Classroom
          </NavLink>
        </nav>

        <div className="teacher-sidebar-footer">
          <div className="teacher-profile-chip">
            <div className="teacher-avatar-circle">
              {user?.displayName?.[0]?.toUpperCase() || '?'}
            </div>
            <div className="teacher-profile-info">
              <div className="teacher-profile-name">{user?.displayName || 'Teacher'}</div>
              <div className="teacher-profile-role">👩‍🏫 Teacher</div>
            </div>
          </div>
          <button className="teacher-logout-btn" onClick={logout} id="teacher-logout-btn">
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="teacher-main">
        <Routes>
          <Route index element={<TeacherOverview />} />
          <Route path="plan" element={<TeacherLessonPlanner />} />
          <Route path="upload" element={<TeacherUpload />} />
          <Route path="resources" element={<TeacherResources />} />
          <Route path="courses" element={<TeacherCourses />} />
          <Route path="students" element={<TeacherStudents />} />
          <Route path="*" element={<Navigate to="/teacher" replace />} />
        </Routes>
      </main>
    </div>
  );
}
